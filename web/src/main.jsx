import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  Clock,
  Code2,
  Copy,
  DatabaseZap,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Filter,
  Flame,
  Gift,
  GitCompare,
  GripVertical,
  Heart,
  History,
  Languages,
  LayoutDashboard,
  LayoutGrid,
  ListFilter,
  LogIn,
  LogOut,
  MessageSquare,
  MessagesSquare,
  Moon,
  MousePointerClick,
  Network,
  PanelLeft,
  Plus,
  Search,
  Send,
  ServerCog,
  Compass,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  TerminalSquare,
  ThumbsUp,
  Trash2,
  Upload,
  UserCircle,
  WandSparkles,
  X,
  Zap
} from "lucide-react";
import { api, clearSession, getStoredSession, storeSession } from "./api";
import "./styles.css";
import "./shell.css";

const iconMap = {
  ServerCog,
  MessagesSquare,
  Code2,
  DatabaseZap,
  Network,
  Languages,
  WandSparkles,
  TerminalSquare,
  Sparkles,
  Search,
  Zap,
  LayoutDashboard
};

const OAUTH_STATE_KEY = "azurekiln:oauth:state";
const OAUTH_VERIFIER_KEY = "azurekiln:oauth:verifier";

function createStationId() {
  if (window.crypto?.randomUUID) {
    return `station_${window.crypto.randomUUID().slice(0, 8)}`;
  }
  return `station_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function createEmptyStation() {
  return {
    id: createStationId(),
    name: "",
    tagline: "",
    description: "",
    url: "",
    apiEndpoint: "",
    cdkUrl: "",
    boardSlug: "relay",
    category: "API 接入",
    tags: [],
    models: [],
    modelLinks: [],
    region: "Global",
    latency: 100,
    uptime: "99.9%",
    status: "online",
    security: [],
    pricing: "待定",
    launchLabel: "点击直达",
    icon: "ServerCog",
    iconUrl: "",
    accent: "blue",
    featured: false,
    clickCount: 0,
    supportsCheckin: false,
    checkinQuota: "",
    score: 90,
    apiShape: "OpenAI Compatible",
    useCases: [],
    docs: ""
  };
}

function App() {
  const storedSession = getStoredSession();
  const [view, setView] = useState(() => (window.location.pathname === "/oauth/callback" ? "oauth-callback" : "explore"));
  const [stations, setStations] = useState([]);
  const [boards, setBoards] = useState([]);
  const [activeBoard, setActiveBoard] = useState("全部");
  const [favorites, setFavorites] = useState([]);
  const [recentIds, setRecentIds] = useState(() => readJson("azurekiln:recent", []));
  const [selectedStationId, setSelectedStationId] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("全部");
  const [activeTags, setActiveTags] = useState([]);
  const [user, setUser] = useState(storedSession.user);
  const [apiError, setApiError] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [probeInfo, setProbeInfo] = useState(null);
  const [statusRefreshing, setStatusRefreshing] = useState(false);
  const [checkingStationIds, setCheckingStationIds] = useState([]);
  const [userVotes, setUserVotes] = useState([]);
  const [adminSubmissions, setAdminSubmissions] = useState([]);
  const [compareIds, setCompareIds] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [submissionOpen, setSubmissionOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem("azurekiln:sidebar") === "collapsed";
    } catch {
      return false;
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const sidebarToggleRef = useRef(null);
  const [theme, setTheme] = useState(() => {
    const stored = localStorage.getItem("azurekiln:theme");
    if (stored === "dark" || stored === "light") return stored;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  useEffect(() => {
    refreshStations();
    refreshBoards();
  }, []);

  useEffect(() => {
    if (window.location.pathname === "/oauth/callback") {
      handleOAuthCallback();
    }
  }, []);

  useEffect(() => {
    if (user) {
      refreshFavorites();
      refreshVotes();
    } else {
      setFavorites([]);
      setUserVotes([]);
    }
  }, [user]);

  useEffect(() => {
    if (view === "admin" && user?.role === "admin") {
      refreshSubmissions();
    }
  }, [view, user]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("azurekiln:theme", theme);
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem("azurekiln:sidebar", sidebarCollapsed ? "collapsed" : "expanded");
    } catch {
      /* 仅 UI 偏好，存储不可用时忽略 */
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [view]);

  const isPublicShell = view === "login" || view === "oauth-callback";

  useEffect(() => {
    if (!drawerOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        sidebarToggleRef.current?.focus();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [drawerOpen]);

  useEffect(() => {
    function syncFromHash() {
      if (window.location.pathname === "/oauth/callback") return;
      const hash = window.location.hash.replace(/^#/, "");
      if (hash.startsWith("/tool/")) {
        const stationId = decodeURIComponent(hash.slice("/tool/".length));
        setSelectedStationId(stationId);
        saveRecent(stationId);
        setView("detail");
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (hash.startsWith("/board/")) {
        setActiveBoard(decodeURIComponent(hash.slice("/board/".length)));
        setView("explore");
      } else if (hash.startsWith("/favorites")) {
        setView("favorites");
      } else if (hash.startsWith("/admin")) {
        setView("admin");
      } else if (hash.startsWith("/login")) {
        setView("login");
      } else {
        setActiveBoard("全部");
        setView("explore");
      }
    }
    window.addEventListener("hashchange", syncFromHash);
    syncFromHash();
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  useEffect(() => {
    if (apiError) return undefined;
    const timer = window.setInterval(() => {
      refreshStationStatuses();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [apiError]);

  const boardStations = useMemo(
    () => (activeBoard === "全部" ? stations : stations.filter((station) => station.boardSlug === activeBoard)),
    [activeBoard, stations]
  );

  const categories = useMemo(
    () => ["全部", ...Array.from(new Set(boardStations.map((station) => station.category))).sort()],
    [boardStations]
  );

  const allTags = useMemo(
    () =>
      Array.from(new Set(boardStations.flatMap((station) => station.tags || []))).sort((a, b) =>
        a.localeCompare(b, "zh-CN")
      ),
    [boardStations]
  );

  const selectedStation = stations.find((station) => station.id === selectedStationId) || stations[0];
  const favoriteIds = favorites.map((station) => station.id);
  const recentStations = recentIds.map((id) => stations.find((station) => station.id === id)).filter(Boolean);

  const filteredStations = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return boardStations.filter((station) => {
      const haystack = [
        station.name,
        station.tagline,
        station.description,
        station.category,
        station.region,
        ...(station.tags || []),
        ...(station.models || [])
      ]
        .join(" ")
        .toLowerCase();
      return (
        (!keyword || haystack.includes(keyword)) &&
        (category === "全部" || station.category === category) &&
        (activeTags.length === 0 || activeTags.every((tag) => station.tags.includes(tag)))
      );
    });
  }, [activeTags, boardStations, category, query]);

  useEffect(() => {
    document.title =
      view === "detail" && selectedStation
        ? `${selectedStation.name} - AzureKiln AI Hub`
        : "AzureKiln AI Hub · AI 导航站";
  }, [view, selectedStation]);

  async function refreshStations() {
    setLoading(true);
    try {
      const data = await api("/api/stations");
      setStations(data.stations);
      setSelectedStationId((current) => current || data.stations[0]?.id || "");
      setApiError("");
      window.setTimeout(() => {
        refreshStationStatuses(false, true);
      }, 0);
    } catch (error) {
      setApiError(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function refreshStationStatuses(manual = false, probe = false) {
    setStatusRefreshing(true);
    try {
      const path = manual ? "/api/admin/stations/check" : probe ? "/api/stations/check" : "/api/stations/status";
      const data = await api(path, {
        method: manual || probe ? "POST" : "GET"
      });
      mergeStatuses(data.statuses);
      setProbeInfo(data.probe);
      if (manual) {
        showToast("已触发实时检测，延迟和状态已更新");
      }
    } catch (error) {
      if (manual) {
        showToast(error.message);
      }
    } finally {
      setStatusRefreshing(false);
    }
  }

  function mergeStatuses(statuses = []) {
    const statusMap = new Map(statuses.map((status) => [status.id, status]));
    const merge = (station) => {
      const status = statusMap.get(station.id);
      return status ? { ...station, ...status } : station;
    };
    setStations((current) => current.map(merge));
    setFavorites((current) => current.map(merge));
  }

  async function refreshStationStatus(stationId) {
    setCheckingStationIds((current) => (current.includes(stationId) ? current : [...current, stationId]));
    try {
      const data = await api(`/api/stations/${stationId}/check`, { method: "POST" });
      mergeStatuses([data.status]);
      showToast("延迟已刷新");
    } catch (error) {
      showToast(error.message);
    } finally {
      setCheckingStationIds((current) => current.filter((id) => id !== stationId));
    }
  }

  async function refreshBoards() {
    try {
      const data = await api("/api/boards");
      setBoards(data.boards);
    } catch {
      // 板块加载失败时回退为不过滤，站点列表仍然可用。
    }
  }

  async function refreshFavorites() {
    try {
      const data = await api("/api/favorites");
      setFavorites(data.stations);
    } catch (error) {
      showToast(error.message);
    }
  }

  async function refreshVotes() {
    try {
      const data = await api("/api/votes");
      setUserVotes(data.stationIds);
    } catch {
      // 点赞记录加载失败不影响浏览
    }
  }

  async function refreshSubmissions() {
    try {
      const data = await api("/api/admin/submissions");
      setAdminSubmissions(data.submissions);
    } catch {
      // 投稿列表加载失败不阻断后台
    }
  }

  async function reviewSubmission(id, action) {
    try {
      const result = await api(`/api/admin/submissions/${id}/review`, {
        method: "POST",
        body: JSON.stringify({ action })
      });
      await refreshSubmissions();
      if (action === "approve") {
        await refreshStations();
        await refreshBoards();
      }
      showToast(
        action === "approve"
          ? result.duplicate
            ? "该链接已收录，投稿已标记通过"
            : "已通过投稿并收录站点"
          : "已拒绝该投稿"
      );
    } catch (error) {
      showToast(error.message);
    }
  }

  function showToast(message) {
    setToast(message);
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => setToast(""), 2400);
  }

  function saveRecent(stationId) {
    setRecentIds((current) => {
      const next = [stationId, ...current.filter((id) => id !== stationId)].slice(0, 8);
      writeJson("azurekiln:recent", next);
      return next;
    });
  }

  function openDetail(stationId) {
    const target = `#/tool/${stationId}`;
    if (window.location.hash === target) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    window.location.hash = target;
  }

  const viewHashes = { explore: "#/", favorites: "#/favorites", login: "#/login", admin: "#/admin" };

  function setViewWithHash(target) {
    const hash = viewHashes[target];
    if (hash === undefined || window.location.hash === hash) {
      setView(target);
      return;
    }
    window.location.hash = hash;
  }

  function setActiveBoardWithHash(slug) {
    const target = slug === "全部" ? "#/" : `#/board/${slug}`;
    if (window.location.hash === target) {
      setActiveBoard(slug);
      return;
    }
    window.location.hash = target;
  }

  async function toggleVote(stationId) {
    if (!user) {
      setViewWithHash("login");
      showToast("请先登录后再点赞站点");
      return;
    }
    try {
      const data = await api(`/api/stations/${stationId}/vote`, { method: "POST" });
      const applyVote = (station) => (station.id === stationId ? { ...station, votes: data.votes } : station);
      setStations((current) => current.map(applyVote));
      setFavorites((current) => current.map(applyVote));
      setUserVotes((current) =>
        data.voted ? [...new Set([...current, stationId])] : current.filter((id) => id !== stationId)
      );
      showToast(data.voted ? "已点赞" : "已取消点赞");
    } catch (error) {
      showToast(error.message);
    }
  }

  async function shareStation(station) {
    const shareData = { title: `${station.name} - AzureKiln AI Hub`, url: window.location.href };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
      throw new Error("share-unsupported");
    } catch (error) {
      if (error?.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(window.location.href);
        showToast("分享链接已复制");
      } catch {
        showToast("复制失败，请手动复制地址");
      }
    }
  }

  function toggleCompare(stationId) {
    setCompareIds((current) => {
      if (current.includes(stationId)) return current.filter((id) => id !== stationId);
      if (current.length >= 3) {
        showToast("最多同时对比 3 个站点");
        return current;
      }
      return [...current, stationId];
    });
  }

  async function submitSubmission(form) {
    await api("/api/submissions", {
      method: "POST",
      body: JSON.stringify(form)
    });
    showToast("投稿已提交，等待管理员审核");
  }

  async function toggleFavorite(stationId) {
    if (!user) {
      setView("login");
      showToast("请先登录后再收藏站点");
      return;
    }
    try {
      if (favoriteIds.includes(stationId)) {
        await api(`/api/favorites/${stationId}`, { method: "DELETE" });
      } else {
        await api(`/api/favorites/${stationId}`, { method: "POST" });
      }
      await refreshFavorites();
    } catch (error) {
      showToast(error.message);
    }
  }

  function toggleTag(tag) {
    setActiveTags((current) => (current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]));
  }

  async function login(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const session = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: String(form.get("email") || "").trim(),
          password: String(form.get("password") || "")
        })
      });
      storeSession(session);
      setUser(session.user);
      setView(session.user.role === "admin" ? "admin" : "explore");
      showToast(session.user.role === "admin" ? "管理员登录成功" : "登录成功");
    } catch (error) {
      showToast(error.message);
    }
  }

  async function register(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      const session = await api("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: String(form.get("name") || "").trim(),
          email: String(form.get("email") || "").trim(),
          password: String(form.get("password") || "")
        })
      });
      storeSession(session);
      setUser(session.user);
      setView("explore");
      showToast("注册成功，欢迎加入");
    } catch (error) {
      showToast(error.message);
    }
  }

  async function startOAuthLogin() {
    const state = createRandomString(24);
    const verifier = createRandomString(64);
    const codeChallenge = await createCodeChallenge(verifier);

    sessionStorage.setItem(OAUTH_STATE_KEY, state);
    sessionStorage.setItem(OAUTH_VERIFIER_KEY, verifier);

    try {
      const data = await api("/api/auth/oauth/authorize-url", {
        method: "POST",
        body: JSON.stringify({ state, codeChallenge })
      });
      window.location.assign(data.url);
    } catch (error) {
      sessionStorage.removeItem(OAUTH_STATE_KEY);
      sessionStorage.removeItem(OAUTH_VERIFIER_KEY);
      showToast(error.message);
    }
  }

  async function handleOAuthCallback() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code") || "";
    const state = params.get("state") || "";
    const expectedState = sessionStorage.getItem(OAUTH_STATE_KEY) || "";
    const codeVerifier = sessionStorage.getItem(OAUTH_VERIFIER_KEY) || "";

    sessionStorage.removeItem(OAUTH_STATE_KEY);
    sessionStorage.removeItem(OAUTH_VERIFIER_KEY);

    try {
      if (!code) {
        throw new Error(params.get("error_description") || params.get("error") || "OAuth 登录没有返回授权码");
      }
      if (!state || state !== expectedState || !codeVerifier) {
        throw new Error("OAuth 登录状态校验失败，请重新登录");
      }

      const session = await api("/api/auth/oauth/callback", {
        method: "POST",
        body: JSON.stringify({ code, codeVerifier })
      });
      storeSession(session);
      setUser(session.user);
      window.history.replaceState({}, "", "/");
      setView(session.user.role === "admin" ? "admin" : "explore");
      showToast(session.user.role === "admin" ? "管理员登录成功" : "登录成功");
    } catch (error) {
      window.history.replaceState({}, "", "/");
      setView("login");
      showToast(error.message);
    }
  }

  function logout() {
    clearSession();
    setUser(null);
    setFavorites([]);
    setView("explore");
    showToast("已退出登录");
  }

  function directLaunch(station) {
    saveRecent(station.id);
    window.open(station.url, "_blank", "noopener,noreferrer");
    recordStationClick(station.id);
  }

  async function recordStationClick(stationId) {
    try {
      const data = await api(`/api/stations/${stationId}/click`, { method: "POST" });
      const applyClickCount = (station) =>
        station.id === stationId ? { ...station, clickCount: data.clickCount } : station;
      setStations((current) => current.map(applyClickCount));
      setFavorites((current) => current.map(applyClickCount));
    } catch {
      // 直达链接已经打开，统计失败不阻断用户操作。
    }
  }

  async function saveStation(station) {
    const payload = { ...station, id: station.id || createStationId() };
    const method = stations.some((item) => item.id === payload.id) ? "PUT" : "POST";
    const path = method === "PUT" ? `/api/admin/stations/${payload.id}` : "/api/admin/stations";
    await api(path, {
      method,
      body: JSON.stringify(payload)
    });
    await refreshStations();
    await refreshBoards();
    showToast("站点已保存");
  }

  async function deleteStation(stationId) {
    await api(`/api/admin/stations/${stationId}`, { method: "DELETE" });
    await refreshStations();
    await refreshFavorites();
    await refreshBoards();
    showToast("站点已删除");
  }

  async function saveBoard(board) {
    const method = boards.some((item) => item.slug === board.slug) ? "PUT" : "POST";
    const path = method === "PUT" ? `/api/admin/boards/${board.slug}` : "/api/admin/boards";
    await api(path, {
      method,
      body: JSON.stringify(board)
    });
    await refreshBoards();
    await refreshStations();
    showToast("板块已保存");
  }

  async function deleteBoard(slug) {
    await api(`/api/admin/boards/${slug}`, { method: "DELETE" });
    if (activeBoard === slug) {
      setActiveBoard("全部");
    }
    await refreshBoards();
    await refreshStations();
    showToast("板块已删除");
  }

  async function reorderStations(ids) {
    const orderMap = new Map(ids.map((id, index) => [id, index]));
    setStations((current) =>
      [...current].sort((a, b) => (orderMap.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (orderMap.get(b.id) ?? Number.MAX_SAFE_INTEGER))
    );

    try {
      await api("/api/admin/stations/order", {
        method: "PUT",
        body: JSON.stringify({ ids })
      });
      showToast("站点排序已保存");
    } catch (error) {
      showToast(error.message);
      await refreshStations();
    }
  }

  async function exportConfiguration() {
    const backup = await api("/api/admin/backup");
    const timestamp = backup.exportedAt.replaceAll(":", "-").replaceAll(".", "-");
    downloadJsonFile(backup, `azurekiln-ai-hub-backup-${timestamp}.json`);
    showToast(`已导出 ${backup.stations.length} 个站点配置`);
  }

  async function exportSqlConfiguration() {
    const backup = await api("/api/admin/backup/sql");
    const timestamp = backup.exportedAt.replaceAll(":", "-").replaceAll(".", "-");
    downloadTextFile(
      backup.sql,
      `azurekiln-ai-hub-stations-${timestamp}.sql`,
      "application/sql;charset=utf-8"
    );
    showToast(`已导出 ${backup.stations} 个站点的 SQL`);
  }

  async function exportEncryptedConfiguration(passphrase) {
    const result = await api("/api/admin/backup/full-encrypted", {
      method: "POST",
      body: JSON.stringify({ passphrase })
    });
    const timestamp = result.exportedAt.replaceAll(":", "-").replaceAll(".", "-");
    downloadTextFile(
      JSON.stringify(result.backup, null, 2),
      `azurekiln-ai-hub-full-${timestamp}.akhub`,
      "application/json;charset=utf-8"
    );
    showToast(
      `全量备份已加密：${result.counts.users} 个用户、${result.counts.stations} 个站点、${result.counts.favorites} 条收藏`
    );
  }

  async function importConfiguration(backup) {
    const result = await api("/api/admin/backup/import", {
      method: "POST",
      body: JSON.stringify(backup)
    });
    await refreshStations();
    showToast(`已导入 ${result.imported} 个站点配置`);
  }

  async function importEncryptedConfiguration(backup, passphrase) {
    const result = await api("/api/admin/backup/full-encrypted/import", {
      method: "POST",
      body: JSON.stringify({ backup, passphrase })
    });
    clearSession();
    setUser(null);
    setFavorites([]);
    setView("login");
    showToast(
      `已恢复 ${result.counts.users} 个用户、${result.counts.stations} 个站点、${result.counts.favorites} 条收藏、${result.counts.comments} 条评论，请重新登录`
    );
  }

  async function copyEndpoint(station) {
    try {
      await navigator.clipboard.writeText(station.apiEndpoint || station.url);
      showToast("API 端点已复制");
    } catch {
      showToast("复制失败，请手动复制");
    }
  }

  return (
    <div
      className={`app-shell${isPublicShell ? " public-shell" : ""}${drawerOpen ? " sidebar-open" : ""}`}
      data-sidebar={sidebarCollapsed ? "collapsed" : "expanded"}
      data-shell={isPublicShell ? "public" : "app"}
    >
      <Header
        view={view}
        setView={setViewWithHash}
        user={user}
        logout={logout}
        theme={theme}
        onToggleTheme={() => setTheme((current) => (current === "dark" ? "light" : "dark"))}
        collapsed={sidebarCollapsed}
        onToggleSidebar={() => setSidebarCollapsed((current) => !current)}
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen((current) => !current)}
        sidebarToggleRef={sidebarToggleRef}
        showSidebarToggle={!isPublicShell}
      />
      {!isPublicShell && (
        <AppSidebar view={view} setView={setViewWithHash} user={user} favoriteCount={favorites.length} />
      )}
      {!isPublicShell && drawerOpen && (
        <>
          <button
            type="button"
            className="sidebar-backdrop"
            aria-label="关闭导航"
            onClick={() => {
              setDrawerOpen(false);
              sidebarToggleRef.current?.focus();
            }}
          />
          <MobileDrawer
            view={view}
            setView={setViewWithHash}
            user={user}
            favoriteCount={favorites.length}
            onClose={() => {
              setDrawerOpen(false);
              sidebarToggleRef.current?.focus();
            }}
          />
        </>
      )}
      <main className="app-main">
        <div className="app-main-inner">
          <div className="main-layout">
            {apiError && <ApiNotice message={apiError} onRetry={refreshStations} />}
            {loading && <div className="loading-card">正在加载站点...</div>}
            {!loading && !apiError && view === "explore" && (
              <ExploreView
                activeTags={activeTags}
                allTags={allTags}
                boards={boards}
                activeBoard={activeBoard}
                categories={categories}
                category={category}
                favoriteIds={favoriteIds}
                filteredStations={filteredStations}
                query={query}
                recentStations={recentStations}
                stations={stations}
                probeInfo={probeInfo}
                statusRefreshing={statusRefreshing}
                checkingStationIds={checkingStationIds}
                userVotes={userVotes}
                setActiveTags={setActiveTags}
                setActiveBoard={setActiveBoardWithHash}
                setCategory={setCategory}
                setQuery={setQuery}
                toggleFavorite={toggleFavorite}
                toggleTag={toggleTag}
                toggleVote={toggleVote}
                openDetail={openDetail}
                directLaunch={directLaunch}
                copyEndpoint={copyEndpoint}
                refreshStationStatuses={refreshStationStatuses}
                refreshStationStatus={refreshStationStatus}
                onSubmitStation={() => setSubmissionOpen(true)}
              />
            )}
            {!loading && !apiError && view === "detail" && selectedStation && (
              <DetailView
                station={selectedStation}
                user={user}
                notify={showToast}
                isFavorite={favoriteIds.includes(selectedStation.id)}
                isVoted={userVotes.includes(selectedStation.id)}
                inCompare={compareIds.includes(selectedStation.id)}
                onBack={() => setViewWithHash("explore")}
                onFavorite={() => toggleFavorite(selectedStation.id)}
                onVote={() => toggleVote(selectedStation.id)}
                onShare={() => shareStation(selectedStation)}
                onCompare={() => toggleCompare(selectedStation.id)}
                onRequireLogin={() => setViewWithHash("login")}
                directLaunch={directLaunch}
                isCheckingLatency={checkingStationIds.includes(selectedStation.id)}
                onRefreshLatency={() => refreshStationStatus(selectedStation.id)}
                related={stations
                  .filter(
                    (station) =>
                      station.id !== selectedStation.id &&
                      station.boardSlug === selectedStation.boardSlug &&
                      station.category === selectedStation.category
                  )
                  .slice(0, 3)}
                openDetail={openDetail}
              />
            )}
            {!loading && !apiError && view === "favorites" && (
              <FavoritesView
                user={user}
                favoriteStations={favorites}
                recentStations={recentStations}
                openDetail={openDetail}
                directLaunch={directLaunch}
                toggleFavorite={toggleFavorite}
                toggleVote={toggleVote}
                userVotes={userVotes}
                setView={setViewWithHash}
                checkingStationIds={checkingStationIds}
                refreshStationStatus={refreshStationStatus}
                copyEndpoint={copyEndpoint}
              />
            )}
            {view === "login" && (
              <LoginView login={login} register={register} startOAuthLogin={startOAuthLogin} setView={setViewWithHash} />
            )}
            {view === "oauth-callback" && <OAuthCallbackView />}
            {!loading && !apiError && view === "admin" && (
              <AdminView
                user={user}
                stations={stations}
                boards={boards}
                saveStation={saveStation}
                deleteStation={deleteStation}
                saveBoard={saveBoard}
                deleteBoard={deleteBoard}
                reorderStations={reorderStations}
                exportConfiguration={exportConfiguration}
                exportSqlConfiguration={exportSqlConfiguration}
                exportEncryptedConfiguration={exportEncryptedConfiguration}
                importConfiguration={importConfiguration}
                importEncryptedConfiguration={importEncryptedConfiguration}
                notify={showToast}
                refreshStationStatuses={refreshStationStatuses}
                statusRefreshing={statusRefreshing}
                probeInfo={probeInfo}
                setView={setViewWithHash}
                adminSubmissions={adminSubmissions}
                reviewSubmission={reviewSubmission}
              />
            )}
          </div>
        </div>
      </main>
      {compareIds.length > 0 && (
        <CompareTray
          stations={compareIds.map((id) => stations.find((station) => station.id === id)).filter(Boolean)}
          onOpen={() => setCompareOpen(true)}
          onClear={() => setCompareIds([])}
          onRemove={toggleCompare}
        />
      )}
      {compareOpen && (
        <CompareDialog
          stations={compareIds.map((id) => stations.find((station) => station.id === id)).filter(Boolean)}
          onClose={() => setCompareOpen(false)}
          onRemove={toggleCompare}
        />
      )}
      {submissionOpen && (
        <SubmissionDialog
          boards={boards}
          onClose={() => setSubmissionOpen(false)}
          onSubmit={submitSubmission}
          notify={showToast}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function Header({
  view,
  setView,
  user,
  logout,
  theme,
  onToggleTheme,
  collapsed,
  onToggleSidebar,
  drawerOpen,
  onToggleDrawer,
  sidebarToggleRef,
  showSidebarToggle
}) {
  const toggleLabel = collapsed ? "展开侧栏" : "折叠侧栏";
  return (
    <header className="app-header">
      <div className="app-header-inner">
        <div className="app-header-left">
          {showSidebarToggle && (
            <>
              <button
                type="button"
                ref={sidebarToggleRef}
                className="shell-icon-button sidebar-toggle"
                onClick={onToggleSidebar}
                aria-label={toggleLabel}
                aria-expanded={!collapsed}
                title={toggleLabel}
              >
                <PanelLeft size={18} />
              </button>
              <button
                type="button"
                className="shell-icon-button drawer-toggle"
                onClick={onToggleDrawer}
                aria-label={drawerOpen ? "关闭导航" : "打开导航"}
                aria-expanded={drawerOpen}
                title={drawerOpen ? "关闭导航" : "打开导航"}
              >
                {drawerOpen ? <X size={18} /> : <PanelLeft size={18} />}
              </button>
            </>
          )}
          <button type="button" className="app-brand" onClick={() => setView("explore")} aria-label="返回首页">
            <span className="brand-mark">AK</span>
            <span className="app-brand-text">AzureKiln AI Hub</span>
          </button>
        </div>
        <div className="app-header-right">
          <button
            type="button"
            className="shell-icon-button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "切换到浅色模式" : "切换到深色模式"}
            title={theme === "dark" ? "切换到浅色模式" : "切换到深色模式"}
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {user ? (
            <AccountMenu user={user} logout={logout} />
          ) : (
            <button type="button" className="shell-login-button" onClick={() => setView("login")}>
              <LogIn size={16} />
              <span>登录</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

function getInitials(name) {
  const value = String(name || "").trim();
  if (!value) return "AK";
  return value.slice(0, 1).toUpperCase();
}

function AccountMenu({ user, logout }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function handlePointerDown(event) {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const roleLabel = user.role === "admin" ? "管理员" : "普通用户";

  return (
    <div className="account-menu" ref={containerRef}>
      <button
        type="button"
        ref={triggerRef}
        className="account-trigger"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`账号菜单：${user.name || "用户"}`}
        title={user.name || "账号"}
      >
        <span className="account-avatar" aria-hidden="true">
          {getInitials(user.name)}
        </span>
        <span className="account-name">
          <span className="account-name-text">{user.name}</span>
          {user.role === "admin" && <span className="account-role">ADMIN</span>}
        </span>
        <ChevronDown size={16} className="account-chevron" />
      </button>
      {open && (
        <div className="account-dropdown" role="menu" aria-label="账号菜单">
          <div className="account-dropdown-header">
            <strong>{user.name}</strong>
            {user.email && <span>{user.email}</span>}
            <small>{user.role === "admin" ? "ADMIN" : "USER"}</small>
          </div>
          <button
            type="button"
            role="menuitem"
            className="account-dropdown-action danger"
            onClick={() => {
              setOpen(false);
              logout();
            }}
          >
            <LogOut size={16} />
            退出登录
          </button>
        </div>
      )}
    </div>
  );
}

function SidebarNav({ view, setView, user, favoriteCount }) {
  const items = [
    { key: "explore", label: "探索站点", icon: Compass, count: null },
    { key: "favorites", label: "我的收藏", icon: Bookmark, count: favoriteCount }
  ];
  if (user?.role === "admin") {
    items.push({ key: "admin", label: "管理后台", icon: LayoutDashboard, count: null });
  }
  return (
    <>
      {items.map((item) => {
        const Icon = item.icon;
        const active = view === item.key;
        return (
          <button
            key={item.key}
            type="button"
            className={`sidebar-nav-item ${active ? "active" : ""}`}
            onClick={() => setView(item.key)}
            title={item.label}
            aria-current={active ? "page" : undefined}
          >
            <Icon size={18} />
            <span className="sidebar-nav-label">{item.label}</span>
            {item.count > 0 && <span className="sidebar-nav-count">{item.count}</span>}
          </button>
        );
      })}
    </>
  );
}

function AppSidebar({ view, setView, user, favoriteCount }) {
  return (
    <aside className="app-sidebar" aria-label="主导航">
      <nav className="app-sidebar-nav">
        <SidebarNav view={view} setView={setView} user={user} favoriteCount={favoriteCount} />
      </nav>
    </aside>
  );
}

function MobileDrawer({ view, setView, user, favoriteCount, onClose }) {
  return (
    <div className="mobile-drawer" role="dialog" aria-modal="true" aria-label="站点导航">
      <div className="mobile-drawer-header">
        <span className="app-brand-text">导航</span>
        <button type="button" className="drawer-close" onClick={onClose} aria-label="关闭导航">
          <X size={18} />
        </button>
      </div>
      <nav className="mobile-drawer-nav">
        <SidebarNav
          view={view}
          setView={(target) => {
            setView(target);
            onClose();
          }}
          user={user}
          favoriteCount={favoriteCount}
        />
      </nav>
    </div>
  );
}

function ApiNotice({ message, onRetry }) {
  return (
    <section className="api-notice">
      <h1>后端 API 尚未连接</h1>
      <p>{message}</p>
      <p>请先配置 MySQL，运行 `npm run db:seed`，再运行 `npm run dev`。</p>
      <button className="primary-button" onClick={onRetry}>
        重试连接
      </button>
    </section>
  );
}

function ExploreView({
  activeTags,
  allTags,
  boards,
  activeBoard,
  categories,
  category,
  favoriteIds,
  filteredStations,
  query,
  recentStations,
  stations,
  probeInfo,
  statusRefreshing,
  userVotes,
  setActiveTags,
  setActiveBoard,
  setCategory,
  setQuery,
  toggleFavorite,
  toggleTag,
  toggleVote,
  openDetail,
  directLaunch,
  copyEndpoint,
  refreshStationStatuses,
  checkingStationIds,
  refreshStationStatus,
  onSubmitStation
}) {
  const searchInputRef = useRef(null);
  const featured = filteredStations.find((station) => station.featured) || filteredStations[0];
  const rest = filteredStations.filter((station) => station.id !== featured?.id);
  const hotStations = useMemo(() => [...stations].sort((a, b) => b.clickCount - a.clickCount).slice(0, 6), [stations]);
  const newestStations = useMemo(
    () =>
      [...stations]
        .filter((station) => station.createdAt)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 6),
    [stations]
  );
  const isFiltering = Boolean(query.trim()) || category !== "全部" || activeTags.length > 0;
  const boardGroups = useMemo(() => {
    if (activeBoard !== "全部") return [];
    const groups = boards
      .map((board) => ({
        board,
        stations: filteredStations.filter((station) => station.boardSlug === board.slug)
      }))
      .filter((group) => group.stations.length > 0);
    // 板块被停用或不存在的站点单独归到「其他」，避免在分组视图里消失
    const knownSlugs = new Set(boards.map((board) => board.slug));
    const orphans = filteredStations.filter((station) => !knownSlugs.has(station.boardSlug));
    if (orphans.length) {
      groups.push({
        board: { slug: "__other", name: "其他", description: "未归入已启用板块的站点", icon: "LayoutGrid", kind: "relay" },
        stations: orphans
      });
    }
    return groups;
  }, [activeBoard, boards, filteredStations]);

  const renderStationCard = (station) => (
    <StationCard
      key={station.id}
      station={station}
      isFavorite={favoriteIds.includes(station.id)}
      isVoted={userVotes.includes(station.id)}
      onFavorite={() => toggleFavorite(station.id)}
      onVote={() => toggleVote(station.id)}
      onOpen={() => openDetail(station.id)}
      onLaunch={() => directLaunch(station)}
      onCopyEndpoint={() => copyEndpoint(station)}
      isCheckingLatency={checkingStationIds.includes(station.id)}
      onRefreshLatency={() => refreshStationStatus(station.id)}
    />
  );

  useEffect(() => {
    function onKeyDown(event) {
      const target = event.target;
      const typing =
        target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if (event.key === "/" && !typing) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <section className="hero-section">
        <div className="hero-copy">
          <div className="eyebrow">
            <Sparkles size={16} />
            AI 导航与直达入口
          </div>
          <h1>统一发现、筛选、收藏和打开你的 AI 站点</h1>
          <p>
            数据来自 MySQL，按板块分组展示：中转站、官方入口等互不混杂。普通用户可以浏览、收藏和直达；管理员登录后可以维护板块和站点。
          </p>
        </div>
        <div className="hero-panel" id="status">
          <div className="metric-row">
            <span>收录站点</span>
            <strong>{stations.length}</strong>
          </div>
          <div className="metric-row">
            <span>平均延迟</span>
            <strong>{Math.round(stations.reduce((sum, station) => sum + station.latency, 0) / stations.length)}ms</strong>
          </div>
          <div className="metric-row">
            <span>在线可用</span>
            <strong>{stations.filter((station) => station.status === "online").length}</strong>
          </div>
          <div className="metric-row">
            <span>实时检测</span>
            <strong>{statusRefreshing ? "检测中" : probeInfo?.lastRun ? "已启用" : "等待中"}</strong>
          </div>
        </div>
      </section>

      <section className="control-panel" aria-label="筛选站点">
        <div className="board-filter-row">
          <div className="filter-label">
            <LayoutGrid size={16} />
            板块
          </div>
          <div className="board-tabs">
            <button className={`chip ${activeBoard === "全部" ? "selected" : ""}`} onClick={() => setActiveBoard("全部")}>
              全部
            </button>
            {boards.map((board) => (
              <button
                key={board.slug}
                className={`chip ${activeBoard === board.slug ? "selected" : ""}`}
                onClick={() => setActiveBoard(board.slug)}
                title={board.description}
              >
                {board.name}
                <span className="board-count">{board.entryCount}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="search-box">
          <Search size={20} />
          <input
            ref={searchInputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索站点、模型、标签、地区...（按 / 快速聚焦）"
          />
        </div>
        <div className="category-row">
          {categories.map((item) => (
            <button key={item} className={`chip ${category === item ? "selected" : ""}`} onClick={() => setCategory(item)}>
              {item}
            </button>
          ))}
        </div>
        <div className="tag-filter-row">
          <div className="filter-label">
            <Filter size={16} />
            标签
          </div>
          <div className="tag-cloud">
            {allTags.slice(0, 20).map((tag) => (
              <button key={tag} className={`tag-chip ${activeTags.includes(tag) ? "selected" : ""}`} onClick={() => toggleTag(tag)}>
                {tag}
              </button>
            ))}
          </div>
          {activeTags.length > 0 && (
            <button className="text-button" onClick={() => setActiveTags([])}>
              清空
            </button>
          )}
        </div>
      </section>

      {recentStations.length > 0 && (
        <section className="recent-strip">
          <div className="section-title inline">
            <History size={18} />
            <span>最近访问</span>
          </div>
          <div className="recent-list">
            {recentStations.map((station) => (
              <button key={station.id} onClick={() => openDetail(station.id)}>
                {station.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {hotStations.length > 0 && (
        <section className="rank-section">
          <div className="section-title inline">
            <Flame size={18} />
            <span>热门站点</span>
          </div>
          <div className="mini-card-row">
            {hotStations.map((station) => (
              <button className="mini-card" key={station.id} onClick={() => openDetail(station.id)}>
                <strong>
                  {station.name}
                  <em className={`mini-board kind-${station.boardKind}`}>{station.boardName}</em>
                </strong>
                <span>{formatClickCount(station.clickCount)} 次访问 · {station.tagline}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {newestStations.length > 0 && (
        <section className="rank-section">
          <div className="section-title inline">
            <Clock size={18} />
            <span>最新收录</span>
          </div>
          <div className="mini-card-row">
            {newestStations.map((station) => (
              <button className="mini-card" key={station.id} onClick={() => openDetail(station.id)}>
                <strong>
                  {station.name}
                  <em className={`mini-board kind-${station.boardKind}`}>{station.boardName}</em>
                </strong>
                <span>{formatDateShort(station.createdAt)} 收录 · {station.tagline}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="results-header">
        <div>
          <h2>站点目录</h2>
          <p>当前匹配 {filteredStations.length} 个站点</p>
        </div>
        <div className="results-actions">
          <button className="secondary-button compact" onClick={onSubmitStation}>
            <Plus size={16} />
            投稿收录
          </button>
          <div className="view-tools">
            <ListFilter size={18} />
            <span>按综合评分排序</span>
          </div>
        </div>
      </section>

      {filteredStations.length === 0 ? (
        <EmptyState title="没有找到匹配站点" action="清空筛选" onAction={() => setActiveTags([])} />
      ) : activeBoard === "全部" && boardGroups.length > 0 ? (
        boardGroups.map((group) => {
          const isDirectory = group.board.kind === "directory";
          const canViewAll = group.board.slug !== "__other";
          // 没有搜索和筛选时每个板块只展示前几条，保证首页能同时看到各个板块
          const limit = isFiltering || !canViewAll ? Infinity : isDirectory ? 12 : 6;
          const visible = group.stations.slice(0, limit);
          const hiddenCount = group.stations.length - visible.length;
          return (
          <section className={`board-section kind-${group.board.kind}`} key={group.board.slug}>
            <BoardSectionHeader
              board={group.board}
              count={group.stations.length}
              onViewAll={canViewAll ? () => setActiveBoard(group.board.slug) : null}
            />
            {isDirectory ? (
              <div className="entry-grid">
                {visible.map((station) => (
                  <EntryTile
                    key={station.id}
                    station={station}
                    isFavorite={favoriteIds.includes(station.id)}
                    onFavorite={() => toggleFavorite(station.id)}
                    onOpen={() => openDetail(station.id)}
                    onLaunch={() => directLaunch(station)}
                  />
                ))}
              </div>
            ) : (
              <div className="station-grid">{visible.map(renderStationCard)}</div>
            )}
            {hiddenCount > 0 && (
              <button className="secondary-button board-section-all" onClick={() => setActiveBoard(group.board.slug)}>
                查看全部 {group.stations.length} 个{group.board.name}
                <ArrowUpRight size={16} />
              </button>
            )}
          </section>
          );
        })
      ) : (
        <section className="station-grid">
          {featured && (
            <StationCard
              station={featured}
              featured
              isFavorite={favoriteIds.includes(featured.id)}
              isVoted={userVotes.includes(featured.id)}
              onFavorite={() => toggleFavorite(featured.id)}
              onVote={() => toggleVote(featured.id)}
              onOpen={() => openDetail(featured.id)}
              onLaunch={() => directLaunch(featured)}
              onCopyEndpoint={() => copyEndpoint(featured)}
              isCheckingLatency={checkingStationIds.includes(featured.id)}
              onRefreshLatency={() => refreshStationStatus(featured.id)}
            />
          )}
          {rest.map(renderStationCard)}
        </section>
      )}
    </>
  );
}

function BoardSectionHeader({ board, count, onViewAll }) {
  const Icon = iconMap[board.icon] || LayoutGrid;
  return (
    <div className="board-section-header">
      <span className="board-section-icon">
        <Icon size={22} />
      </span>
      <div className="board-section-title">
        <h2>
          {board.name}
          <span className="board-section-count">{count}</span>
        </h2>
        {board.description && <p>{board.description}</p>}
      </div>
      {onViewAll && (
        <button className="text-button board-section-more" onClick={onViewAll}>
          只看{board.name}
          <ArrowUpRight size={16} />
        </button>
      )}
    </div>
  );
}

// 官方入口等目录型板块用紧凑磁贴展示，和中转站的完整卡片区分开
function EntryTile({ station, isFavorite, onFavorite, onOpen, onLaunch }) {
  const Icon = iconMap[station.icon] || Sparkles;
  return (
    <article className={`entry-tile accent-${station.accent}`}>
      <button className="entry-main" onClick={onOpen} title={station.description}>
        <StationIcon station={station} Icon={Icon} className="station-icon entry-icon" size={20} />
        <span className="entry-text">
          <strong>{station.name}</strong>
          <span>{station.tagline}</span>
        </span>
      </button>
      <div className="entry-actions">
        <button
          className={`bookmark-button ${isFavorite ? "saved" : ""}`}
          onClick={onFavorite}
          aria-label={isFavorite ? "取消收藏" : "收藏站点"}
        >
          <Bookmark size={16} fill={isFavorite ? "currentColor" : "none"} />
        </button>
        <button className="entry-launch" onClick={onLaunch} aria-label={`访问 ${station.name}`} title={station.launchLabel}>
          <ArrowUpRight size={18} />
        </button>
      </div>
    </article>
  );
}

function StationCard({
  station,
  featured = false,
  isFavorite,
  isVoted = false,
  onFavorite,
  onVote,
  onOpen,
  onLaunch,
  onCopyEndpoint,
  isCheckingLatency = false,
  onRefreshLatency
}) {
  const Icon = iconMap[station.icon] || ServerCog;
  const isRelayBoard = station.boardKind === "relay";
  return (
    <article className={`station-card accent-${station.accent} ${featured ? "featured" : ""}`}>
      <div className="card-top">
        <StationIcon station={station} Icon={Icon} className="station-icon" size={26} />
        <div className="card-meta-badges">
          {isRelayBoard && (
            <span
              className={`checkin-badge ${station.supportsCheckin ? "supported" : ""}`}
              title={getCheckinLabel(station)}
              aria-label={getCheckinLabel(station)}
            >
              <Gift size={15} />
              {station.supportsCheckin && station.checkinQuota && <span>{station.checkinQuota}</span>}
            </span>
          )}
          <button
            className={`vote-badge ${isVoted ? "voted" : ""}`}
            onClick={onVote}
            aria-label={isVoted ? "取消点赞" : "点赞站点"}
            title={isVoted ? "取消点赞" : "点赞站点"}
          >
            <ThumbsUp size={15} />
            {station.votes ?? 0}
          </button>
          <span className="click-badge" title="点击量">
            <MousePointerClick size={15} />
            {formatClickCount(station.clickCount)}
          </span>
        </div>
        <button
          className={`bookmark-button ${isFavorite ? "saved" : ""}`}
          onClick={onFavorite}
          aria-label={isFavorite ? "取消收藏" : "收藏站点"}
        >
          <Bookmark size={18} fill={isFavorite ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="station-heading">
        <button className="title-button" onClick={onOpen}>
          {station.name}
        </button>
        <span className={`status-pill ${station.status}`}>
          <span />
          {station.status === "online" ? "Online" : station.status === "degraded" ? "Degraded" : "Offline"}
        </span>
      </div>
      <div className="probe-meta">
        <span>{station.lastCheckedAt ? `最后检测 ${formatRelativeTime(station.lastCheckedAt)}` : "等待首次检测"}</span>
        {station.statusError && <span className="probe-error">{station.statusError}</span>}
      </div>
      <p className="station-tagline">{station.tagline}</p>
      <p className="station-description">{station.description}</p>
      {isRelayBoard && (
        <div className="endpoint-box">
          <span>API 端点</span>
          <code>{station.apiEndpoint || station.url}</code>
          <button type="button" onClick={onCopyEndpoint} aria-label="复制 API 端点" title="复制 API 端点">
            <Copy size={15} />
          </button>
        </div>
      )}
      <div className="tag-row">
        {station.tags.slice(0, featured ? 5 : 3).map((tag) => (
          <span key={tag}>{tag}</span>
        ))}
      </div>
      <div className="stat-grid">
        <Metric
          label="延迟"
          value={`${station.latency}ms`}
          action={<LatencyRefreshButton isChecking={isCheckingLatency} onClick={onRefreshLatency} />}
        />
        <Metric label="区域" value={station.region} />
      </div>
      <div className="card-actions">
        <button className="secondary-button" onClick={onOpen}>
          查看详情
        </button>
        {station.cdkUrl && (
          <a className="secondary-button" href={station.cdkUrl} target="_blank" rel="noreferrer">
            CDK/签到
            <ExternalLink size={18} />
          </a>
        )}
        <button className="primary-button" onClick={onLaunch}>
          {station.launchLabel}
          <ArrowUpRight size={18} />
        </button>
      </div>
    </article>
  );
}

function StationIcon({ station, Icon, className, size }) {
  if (station.iconUrl) {
    return (
      <div className={className}>
        <img src={station.iconUrl} alt="" loading="lazy" />
      </div>
    );
  }
  return (
    <div className={className}>
      <Icon size={size} />
    </div>
  );
}

function Metric({ label, value, action = null }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <div className="metric-value-row">
        <strong>{value}</strong>
        {action}
      </div>
    </div>
  );
}

function LatencyRefreshButton({ isChecking = false, onClick }) {
  if (!onClick) return null;
  return (
    <button
      type="button"
      className={`latency-refresh ${isChecking ? "loading" : ""}`}
      onClick={onClick}
      disabled={isChecking}
      aria-label="刷新延迟"
      title="刷新延迟"
    >
      <Zap size={14} />
    </button>
  );
}

function DetailView({
  station,
  user,
  notify,
  isFavorite,
  isVoted = false,
  inCompare = false,
  onBack,
  onFavorite,
  onVote,
  onShare,
  onCompare,
  onRequireLogin,
  directLaunch,
  related,
  openDetail,
  isCheckingLatency = false,
  onRefreshLatency
}) {
  const Icon = iconMap[station.icon] || ServerCog;
  const isRelayBoard = station.boardKind === "relay";
  return (
    <section className="detail-page">
      <button className="back-button" onClick={onBack}>
        <ArrowLeft size={18} />
        返回目录
      </button>
      <div className="detail-hero">
        <div className="detail-main">
          <div className="detail-title-row">
            <StationIcon station={station} Icon={Icon} className={`detail-icon accent-${station.accent}`} size={34} />
            <div>
              <div className="breadcrumbs">探索 / {station.category} / {station.name}</div>
              <h1>{station.name}</h1>
              <p>{station.description}</p>
            </div>
          </div>
          <div className="tag-row large">
            {station.tags.map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
        </div>
        <aside className="launch-panel">
          <div className="score-ring">
            <strong>{station.score}</strong>
            <span>综合评分</span>
          </div>
          <button className="primary-button full" onClick={() => directLaunch(station)}>
            点击直达
            <ExternalLink size={18} />
          </button>
          {station.cdkUrl && (
            <a className="secondary-button full" href={station.cdkUrl} target="_blank" rel="noreferrer">
              CDK/签到站
              <ExternalLink size={18} />
            </a>
          )}
          <button className={`secondary-button full ${isFavorite ? "saved" : ""}`} onClick={onFavorite}>
            <Heart size={18} fill={isFavorite ? "currentColor" : "none"} />
            {isFavorite ? "已收藏" : "加入收藏"}
          </button>
          <button className={`secondary-button full ${isVoted ? "saved" : ""}`} onClick={onVote}>
            <ThumbsUp size={18} />
            {isVoted ? "已点赞" : "点赞支持"}
            <span className="launch-count">{station.votes ?? 0}</span>
          </button>
          <div className="launch-split">
            <button className="secondary-button full" onClick={onShare}>
              <Share2 size={18} />
              分享
            </button>
            <button className={`secondary-button full ${inCompare ? "saved" : ""}`} onClick={onCompare}>
              <GitCompare size={18} />
              {inCompare ? "移出对比" : "加入对比"}
            </button>
          </div>
        </aside>
      </div>

      <div className="detail-grid">
        <section className="panel-card">
          <h2>性能概览</h2>
          <div className="wide-stat-grid">
            <Metric
              label="平均延迟"
              value={`${station.latency}ms`}
              action={<LatencyRefreshButton isChecking={isCheckingLatency} onClick={onRefreshLatency} />}
            />
            {isRelayBoard && <Metric label="30 天可用率" value={station.uptime} />}
            <Metric label="区域" value={station.region} />
            {isRelayBoard && <Metric label="接口形态" value={station.apiShape} />}
          </div>
          <div className="pulse-chart" aria-label="性能趋势图">
            {[42, 54, 48, 70, 62, 88, 64, 76, 58, 80, 66, 72].map((height, index) => (
              <span key={index} style={{ height: `${height}%` }} />
            ))}
          </div>
        </section>

        {(station.models.length > 0 || station.modelLinks.length > 0) && (
          <ModelCompatibilityPanel models={station.models} modelLinks={station.modelLinks} />
        )}
        {station.security.length > 0 && <InfoPanel title="安全与治理" items={station.security} icon={<ShieldCheck size={18} />} />}

        {isRelayBoard && (
          <section className="panel-card">
            <h2>价格与用途</h2>
            <div className="pricing-box">{station.pricing}</div>
            <div className="tag-row">
              {station.useCases.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
            <a className="docs-link" href={station.docs} target="_blank" rel="noreferrer">
              查看文档 <ArrowUpRight size={16} />
            </a>
          </section>
        )}
        {!isRelayBoard && (
          <section className="panel-card">
            <h2>站点信息</h2>
            <div className="list-stack">
              <div className="list-item">
                <ExternalLink size={18} />
                <span>{station.url}</span>
              </div>
              <div className="list-item">
                <LayoutDashboard size={18} />
                <span>所属板块：{station.boardName || station.boardSlug}</span>
              </div>
            </div>
            <a className="docs-link" href={station.docs} target="_blank" rel="noreferrer">
              查看文档 <ArrowUpRight size={16} />
            </a>
          </section>
        )}
      </div>

      <CommentsPanel station={station} user={user} notify={notify} onRequireLogin={onRequireLogin} />

      {related.length > 0 && (
        <section className="related-section">
          <h2>同类推荐</h2>
          <div className="mini-card-row">
            {related.map((item) => (
              <button className="mini-card" key={item.id} onClick={() => openDetail(item.id)}>
                <strong>{item.name}</strong>
                <span>{item.tagline}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}

function InfoPanel({ title, items, icon }) {
  return (
    <section className="panel-card">
      <h2>{title}</h2>
      <div className="list-stack">
        {items.map((item) => (
          <div className="list-item" key={item}>
            {icon}
            <span>{item}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function ModelCompatibilityPanel({ models = [], modelLinks = [] }) {
  const linksByName = new Map(modelLinks.map((item) => [item.name, item.url]));
  const names = [...new Set([...models, ...modelLinks.map((item) => item.name)])];

  return (
    <section className="panel-card">
      <h2>模型兼容</h2>
      <div className="list-stack">
        {names.map((name) => {
          const officialUrl = linksByName.get(name);
          return (
            <div className="list-item model-list-item" key={name}>
              <CheckCircle2 size={18} />
              <span>{name}</span>
              {officialUrl && (
                <a href={officialUrl} target="_blank" rel="noreferrer" aria-label={`访问 ${name} 官网`}>
                  官网
                  <ExternalLink size={15} />
                </a>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function FavoritesView({
  user,
  favoriteStations,
  recentStations,
  openDetail,
  directLaunch,
  toggleFavorite,
  toggleVote,
  userVotes,
  setView,
  checkingStationIds,
  refreshStationStatus,
  copyEndpoint
}) {
  if (!user) {
    return (
      <section className="auth-required">
        <div className="auth-card">
          <UserCircle size={42} />
          <h1>登录后查看收藏列表</h1>
          <p>收藏夹现在保存在 MySQL 的 favorites 表中，换浏览器也能跟随账号同步。</p>
          <button className="primary-button" onClick={() => setView("login")}>
            立即登录
            <LogIn size={18} />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="favorites-layout">
      <aside className="sidebar">
        <h2>收藏夹</h2>
        <button className="sidebar-item active">
          <Bookmark size={18} />
          全部收藏 <span>{favoriteStations.length}</span>
        </button>
        <button className="sidebar-item">
          <History size={18} />
          最近访问 <span>{recentStations.length}</span>
        </button>
        <button className="sidebar-item">
          <Star size={18} />
          高评分 <span>{favoriteStations.filter((station) => station.score >= 95).length}</span>
        </button>
      </aside>
      <div className="favorites-main">
        <div className="results-header">
          <div>
            <h1>我的收藏</h1>
            <p>{user.email} 的常用站点列表</p>
          </div>
          <button className="secondary-button" onClick={() => setView("explore")}>
            <LayoutGrid size={18} />
            继续探索
          </button>
        </div>
        {favoriteStations.length === 0 ? (
          <EmptyState title="还没有收藏站点" action="去探索" onAction={() => setView("explore")} />
        ) : (
          <div className="favorites-grid">
            {favoriteStations.map((station) => (
              <StationCard
                key={station.id}
                station={station}
                isFavorite
                isVoted={userVotes.includes(station.id)}
                onFavorite={() => toggleFavorite(station.id)}
                onVote={() => toggleVote(station.id)}
                onOpen={() => openDetail(station.id)}
                onLaunch={() => directLaunch(station)}
                onCopyEndpoint={() => copyEndpoint(station)}
                isCheckingLatency={checkingStationIds.includes(station.id)}
                onRefreshLatency={() => refreshStationStatus(station.id)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function LoginView({ login, register, startOAuthLogin, setView }) {
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState("login");
  const isLogin = mode === "login";
  return (
    <section className="login-page">
      <form className="login-card" onSubmit={isLogin ? login : register}>
        <button type="button" className="close-login" onClick={() => setView("explore")} aria-label="关闭登录">
          <X size={18} />
        </button>
        <div className="login-brand">
          <span className="brand-mark">AK</span>
          <h1>{isLogin ? "欢迎回来" : "创建账号"}</h1>
          <p>
            {isLogin
              ? "管理员账号会进入管理后台；普通账号进入收藏和浏览体验。"
              : "注册后可以收藏、点赞和评论站点，不需要管理员审核。"}
          </p>
        </div>
        {!isLogin && (
          <label>
            昵称
            <input name="name" type="text" placeholder="怎么称呼你" maxLength={60} required />
          </label>
        )}
        <label>
          邮箱
          <input
            name="email"
            type="email"
            placeholder={isLogin ? "admin@azurekiln.ai" : "you@example.com"}
            defaultValue={isLogin ? "admin@azurekiln.ai" : undefined}
          />
        </label>
        <label>
          密码
          <div className="password-field">
            <input
              name="password"
              type={showPassword ? "text" : "password"}
              placeholder={isLogin ? "admin123456" : "至少 6 位"}
              minLength={isLogin ? undefined : 6}
            />
            <button type="button" onClick={() => setShowPassword((value) => !value)}>
              {showPassword ? "隐藏" : "显示"}
            </button>
          </div>
        </label>
        {isLogin && (
          <div className="form-row">
            <span>默认管理员：admin@azurekiln.ai / admin123456</span>
          </div>
        )}
        <button className="primary-button full" type="submit">
          {isLogin ? "登录" : "注册并登录"}
          <ArrowUpRight size={18} />
        </button>
        <button
          type="button"
          className="text-button auth-switch"
          onClick={() => setMode(isLogin ? "register" : "login")}
        >
          {isLogin ? "没有账号？注册一个" : "已有账号？去登录"}
        </button>
        <div className="oauth-divider">
          <span>或</span>
        </div>
        <button className="secondary-button full" type="button" onClick={startOAuthLogin}>
          <LogIn size={18} />
          使用 AzureKiln OAuth 登录
        </button>
      </form>
    </section>
  );
}

function OAuthCallbackView() {
  return (
    <section className="auth-required">
      <div className="auth-card">
        <LogIn size={42} />
        <h1>正在完成登录</h1>
        <p>正在校验 AzureKiln OAuth 授权结果。</p>
      </div>
    </section>
  );
}

function AdminView({
  user,
  stations,
  boards,
  saveStation,
  deleteStation,
  saveBoard,
  deleteBoard,
  reorderStations,
  exportConfiguration,
  exportSqlConfiguration,
  exportEncryptedConfiguration,
  importConfiguration,
  importEncryptedConfiguration,
  notify,
  refreshStationStatuses,
  statusRefreshing,
  probeInfo,
  setView,
  adminSubmissions,
  reviewSubmission
}) {
  const [editing, setEditing] = useState(() => createEmptyStation());
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [draggingStationId, setDraggingStationId] = useState("");
  const [encryptedBackupRequest, setEncryptedBackupRequest] = useState(null);
  const backupInputRef = useRef(null);
  const encryptedBackupInputRef = useRef(null);

  if (!user) {
    return (
      <section className="auth-required">
        <div className="auth-card">
          <LayoutDashboard size={42} />
          <h1>请先登录管理员账号</h1>
          <button className="primary-button" onClick={() => setView("login")}>
            登录
          </button>
        </div>
      </section>
    );
  }

  if (user.role !== "admin") {
    return (
      <section className="auth-required">
        <div className="auth-card">
          <ShieldCheck size={42} />
          <h1>只有管理员可以访问管理页</h1>
          <p>后端接口也会校验 JWT 中的 role，普通用户不能调用新增、编辑、删除接口。</p>
          <button className="secondary-button" onClick={() => setView("explore")}>
            返回探索
          </button>
        </div>
      </section>
    );
  }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await saveStation(editing);
      setEditing(createEmptyStation());
    } catch (error) {
      notify(error.message);
    } finally {
      setSaving(false);
    }
  }

  function moveStation(fromId, toId) {
    if (!fromId || !toId || fromId === toId) return;

    const ids = stations.map((station) => station.id);
    const fromIndex = ids.indexOf(fromId);
    const toIndex = ids.indexOf(toId);
    if (fromIndex < 0 || toIndex < 0) return;

    const nextIds = [...ids];
    const [movedId] = nextIds.splice(fromIndex, 1);
    nextIds.splice(toIndex, 0, movedId);
    reorderStations(nextIds);
  }

  async function handleExport() {
    setExporting(true);
    try {
      await exportConfiguration();
    } catch (error) {
      notify(error.message);
    } finally {
      setExporting(false);
    }
  }

  async function handleSqlExport() {
    setExporting(true);
    try {
      await exportSqlConfiguration();
    } catch (error) {
      notify(error.message);
    } finally {
      setExporting(false);
    }
  }

  async function handleImport(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setImporting(true);
    try {
      const backup = JSON.parse(await file.text());
      if (
        backup?.format !== "azurekiln-ai-hub-backup" ||
        backup.version !== 1 ||
        !Array.isArray(backup.stations)
      ) {
        throw new Error("所选文件不是有效的 AzureKiln AI Hub 备份");
      }
      const confirmed = window.confirm(
        `将导入 ${backup.stations.length} 个站点配置。同 ID 站点会被覆盖，其他现有站点会保留。是否继续？`
      );
      if (confirmed) await importConfiguration(backup);
    } catch (error) {
      notify(error instanceof SyntaxError ? "备份文件不是有效的 JSON" : error.message);
    } finally {
      setImporting(false);
    }
  }

  async function handleEncryptedImportFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      const backup = JSON.parse(await file.text());
      if (backup?.format !== "azurekiln-ai-hub-encrypted-backup" || backup.version !== 1) {
        throw new Error("所选文件不是有效的 AzureKiln 加密备份");
      }
      setEncryptedBackupRequest({ mode: "import", backup });
    } catch (error) {
      notify(error instanceof SyntaxError ? "加密备份文件不是有效的 JSON" : error.message);
    }
  }

  return (
    <section className="admin-layout">
      <div className="results-header">
        <div>
          <h1>管理后台</h1>
          <p>管理板块与站点，新增、编辑、删除。所有改动写入 MySQL。</p>
        </div>
        <div className="admin-header-actions">
          <input
            ref={backupInputRef}
            className="visually-hidden"
            type="file"
            accept="application/json,.json"
            onChange={handleImport}
          />
          <input
            ref={encryptedBackupInputRef}
            className="visually-hidden"
            type="file"
            accept=".akhub,application/json"
            onChange={handleEncryptedImportFile}
          />
          <button
            className="secondary-button"
            type="button"
            onClick={() => backupInputRef.current?.click()}
            disabled={importing}
          >
            <Upload size={18} />
            {importing ? "导入中..." : "导入配置"}
          </button>
          <button className="secondary-button" type="button" onClick={handleExport} disabled={exporting}>
            <Download size={18} />
            {exporting ? "导出中..." : "导出 JSON"}
          </button>
          <button className="secondary-button" type="button" onClick={handleSqlExport} disabled={exporting}>
            <DatabaseZap size={18} />
            {exporting ? "导出中..." : "导出 SQL"}
          </button>
          <button
            className="secondary-button"
            type="button"
            onClick={() => setEncryptedBackupRequest({ mode: "export" })}
          >
            <ShieldCheck size={18} />
            全量加密导出
          </button>
          <button
            className="secondary-button"
            type="button"
            onClick={() => encryptedBackupInputRef.current?.click()}
          >
            <Upload size={18} />
            恢复加密备份
          </button>
          <button className="secondary-button" onClick={() => refreshStationStatuses(true)} disabled={statusRefreshing}>
            {statusRefreshing ? "检测中..." : "立即检测延迟"}
          </button>
          <button className="secondary-button" onClick={() => setEditing(createEmptyStation())}>
          <Plus size={18} />
          新增站点
          </button>
        </div>
      </div>

      {encryptedBackupRequest && (
        <EncryptedBackupDialog
          mode={encryptedBackupRequest.mode}
          onClose={() => setEncryptedBackupRequest(null)}
          onExport={exportEncryptedConfiguration}
          onImport={(passphrase) => importEncryptedConfiguration(encryptedBackupRequest.backup, passphrase)}
          notify={notify}
        />
      )}

      <div className="probe-strip compact">
        <div>
          <strong>实时探测</strong>
          <span>
            {probeInfo?.lastRun
              ? `最近检测：${formatRelativeTime(probeInfo.lastRun)}`
              : "后端启动后会定时检测，也可以手动触发"}
          </span>
        </div>
      </div>

      <BoardManager boards={boards} saveBoard={saveBoard} deleteBoard={deleteBoard} notify={notify} />

      <SubmissionsPanel submissions={adminSubmissions} onReview={reviewSubmission} />

      <div className="admin-grid">
        <form className="admin-form panel-card" onSubmit={submit}>
          <h2>{stations.some((item) => item.id === editing.id) ? "编辑站点" : "新增站点"}</h2>
          <AdminInput label="名称" value={editing.name} onChange={(value) => setEditing({ ...editing, name: value })} required />
          <AdminInput label="直达链接" value={editing.url} onChange={(value) => setEditing({ ...editing, url: value })} required />
          <AdminInput
            label="API 端点"
            value={editing.apiEndpoint || ""}
            onChange={(value) => setEditing({ ...editing, apiEndpoint: value })}
          />
          <AdminInput
            label="CDK/签到站链接"
            value={editing.cdkUrl || ""}
            onChange={(value) => setEditing({ ...editing, cdkUrl: value })}
          />
          <AdminInput label="一句话描述" value={editing.tagline} onChange={(value) => setEditing({ ...editing, tagline: value })} />
          <AdminTextarea label="详情描述" value={editing.description} onChange={(value) => setEditing({ ...editing, description: value })} />
          <div className="admin-form-row">
            <AdminSelect
              label="所属板块"
              value={editing.boardSlug || "relay"}
              options={boards.map((board) => ({ value: board.slug, label: board.name }))}
              onChange={(value) => setEditing({ ...editing, boardSlug: value })}
            />
            <AdminInput label="分类" value={editing.category} onChange={(value) => setEditing({ ...editing, category: value })} />
          </div>
          <div className="admin-form-row">
            <AdminSelect
              label="区域"
              value={editing.region}
              options={["Global", "China"]}
              onChange={(value) => setEditing({ ...editing, region: value })}
            />
            <label>
              状态
              <select value={editing.status} onChange={(event) => setEditing({ ...editing, status: event.target.value })}>
                <option value="online">online</option>
                <option value="degraded">degraded</option>
                <option value="offline">offline</option>
              </select>
            </label>
          </div>
          <AdminInput label="标签（逗号分隔）" value={editing.tags.join(", ")} onChange={(value) => setEditing({ ...editing, tags: splitList(value) })} />
          <AdminInput label="模型（逗号分隔）" value={editing.models.join(", ")} onChange={(value) => setEditing({ ...editing, models: splitList(value) })} />
          <ModelLinksEditor
            items={editing.modelLinks || []}
            onChange={(modelLinks) => setEditing({ ...editing, modelLinks })}
          />
          <AdminInput label="安全能力（逗号分隔）" value={editing.security.join(", ")} onChange={(value) => setEditing({ ...editing, security: splitList(value) })} />
          <AdminInput label="使用场景（逗号分隔）" value={editing.useCases.join(", ")} onChange={(value) => setEditing({ ...editing, useCases: splitList(value) })} />
          <div className="admin-form-row">
            <AdminInput label="价格" value={editing.pricing} onChange={(value) => setEditing({ ...editing, pricing: value })} />
            <AdminInput label="接口形态" value={editing.apiShape} onChange={(value) => setEditing({ ...editing, apiShape: value })} />
          </div>
          <div className="admin-form-row">
            <AdminInput label="内置图标" value={editing.icon} onChange={(value) => setEditing({ ...editing, icon: value })} />
            <AdminInput label="图标 URL" value={editing.iconUrl || ""} onChange={(value) => setEditing({ ...editing, iconUrl: value })} />
          </div>
          <AdminInput label="强调色" value={editing.accent} onChange={(value) => setEditing({ ...editing, accent: value })} />
          <AdminInput label="按钮文案" value={editing.launchLabel} onChange={(value) => setEditing({ ...editing, launchLabel: value })} />
          <AdminInput label="文档链接" value={editing.docs} onChange={(value) => setEditing({ ...editing, docs: value })} />
          <AdminInput
            label="点击量"
            type="number"
            value={editing.clickCount || 0}
            onChange={(value) => setEditing({ ...editing, clickCount: Number(value || 0) })}
          />
          <label className="checkbox-label admin-checkbox">
            <input
              type="checkbox"
              checked={Boolean(editing.supportsCheckin)}
              onChange={(event) => setEditing({ ...editing, supportsCheckin: event.target.checked })}
            />
            支持签到领额度
          </label>
          <AdminInput
            label="签到可领额度"
            value={editing.checkinQuota || ""}
            onChange={(value) => setEditing({ ...editing, checkinQuota: value })}
          />
          <label className="checkbox-label admin-checkbox">
            <input
              type="checkbox"
              checked={editing.featured}
              onChange={(event) => setEditing({ ...editing, featured: event.target.checked })}
            />
            设为推荐站点
          </label>
          <button className="primary-button full" type="submit" disabled={saving}>
            {saving ? "保存中..." : "保存到 MySQL"}
          </button>
        </form>

        <div className="admin-table panel-card">
          <h2>站点列表</h2>
          <div className="admin-list">
            {stations.map((station) => (
              <div
                className={`admin-row ${draggingStationId === station.id ? "dragging" : ""}`}
                key={station.id}
                draggable
                onDragStart={(event) => {
                  setDraggingStationId(station.id);
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", station.id);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  moveStation(event.dataTransfer.getData("text/plain"), station.id);
                  setDraggingStationId("");
                }}
                onDragEnd={() => setDraggingStationId("")}
              >
                <button className="drag-handle" type="button" aria-label="拖拽排序" title="拖拽排序">
                  <GripVertical size={18} />
                </button>
                <div className="admin-row-main">
                  <strong>{station.name}</strong>
                  <span>{station.boardName || station.boardSlug} · {station.category} · {station.url}</span>
                </div>
                <div className="admin-actions">
                  <button className="icon-button" onClick={() => setEditing(station)} aria-label="编辑">
                    <Edit3 size={18} />
                  </button>
                  <button className="icon-button danger" onClick={() => deleteStation(station.id)} aria-label="删除">
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function BoardManager({ boards, saveBoard, deleteBoard, notify }) {
  const emptyBoard = { slug: "", name: "", description: "", icon: "LayoutGrid", kind: "directory" };
  const [editing, setEditing] = useState(emptyBoard);
  const [saving, setSaving] = useState(false);
  const editingExists = boards.some((board) => board.slug === editing.slug);

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await saveBoard(editing);
      setEditing(emptyBoard);
    } catch (error) {
      notify(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function removeBoard(board) {
    if (!window.confirm(`确定删除板块「${board.name}」？`)) return;
    try {
      await deleteBoard(board.slug);
    } catch (error) {
      notify(error.message);
    }
  }

  return (
    <section className="panel-card board-manager">
      <div className="board-manager-header">
        <h2>板块管理</h2>
        <p>站点按板块组织。新增板块后即可在站点表单中选择；删除板块前需要先清空其中的站点。</p>
      </div>
      <div className="board-manager-grid">
        <form className="admin-form" onSubmit={submit}>
          <div className="admin-form-row">
            <AdminInput label="板块名称" value={editing.name} onChange={(value) => setEditing({ ...editing, name: value })} required />
            <AdminInput
              label="板块标识（小写字母/数字/中划线）"
              value={editing.slug}
              onChange={(value) => setEditing({ ...editing, slug: value.toLowerCase() })}
              required
              disabled={editingExists}
            />
          </div>
          <AdminInput
            label="描述"
            value={editing.description}
            onChange={(value) => setEditing({ ...editing, description: value })}
          />
          <div className="admin-form-row">
            <AdminSelect
              label="板块类型"
              value={editing.kind}
              options={[
                { value: "directory", label: "导航目录（通用站点）" },
                { value: "relay", label: "中转站（含 API 专属字段）" }
              ]}
              onChange={(value) => setEditing({ ...editing, kind: value })}
            />
            <AdminInput label="图标" value={editing.icon} onChange={(value) => setEditing({ ...editing, icon: value })} />
          </div>
          <div className="board-manager-actions">
            <button className="primary-button" type="submit" disabled={saving}>
              <Plus size={18} />
              {saving ? "保存中..." : editingExists ? "保存修改" : "新增板块"}
            </button>
            {editingExists && (
              <button className="secondary-button" type="button" onClick={() => setEditing(emptyBoard)}>
                取消编辑
              </button>
            )}
          </div>
        </form>
        <div className="board-list">
          {boards.map((board) => (
            <div className="admin-row static" key={board.slug}>
              <div className="admin-row-main">
                <strong>{board.name}</strong>
                <span>
                  {board.slug} · {board.kind === "relay" ? "中转站" : "导航目录"} · {board.entryCount} 个站点
                </span>
              </div>
              <div className="admin-actions">
                <button
                  className="icon-button"
                  onClick={() => setEditing({ ...board })}
                  aria-label={`编辑板块 ${board.name}`}
                  title="编辑板块"
                >
                  <Edit3 size={18} />
                </button>
                <button
                  className="icon-button danger"
                  onClick={() => removeBoard(board)}
                  disabled={board.slug === "relay"}
                  aria-label={`删除板块 ${board.name}`}
                  title={board.slug === "relay" ? "默认板块不能删除" : "删除板块"}
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function SubmissionsPanel({ submissions, onReview }) {
  const pendingCount = submissions.filter((submission) => submission.status === "pending").length;
  return (
    <section className="panel-card board-manager">
      <div className="board-manager-header">
        <h2>投稿审核</h2>
        <p>
          {pendingCount > 0
            ? `${pendingCount} 条投稿等待处理，通过后会自动进入对应板块。`
            : "暂无待处理的投稿。用户在探索页点击「投稿收录」提交的站点会出现在这里。"}
        </p>
      </div>
      {submissions.length === 0 ? (
        <p className="submissions-empty">还没有收到用户投稿。</p>
      ) : (
        <div className="board-list">
          {submissions.map((submission) => (
            <div className="admin-row static" key={submission.id}>
              <div className="admin-row-main">
                <strong>{submission.name}</strong>
                <span>
                  {submission.url} · 建议{submission.boardSlug}板块 · {submission.category}
                </span>
                {submission.tagline && <span>{submission.tagline}</span>}
                {submission.contact && <span>联系方式：{submission.contact}</span>}
              </div>
              <div className="admin-actions">
                {submission.status === "pending" ? (
                  <>
                    <button className="primary-button compact" onClick={() => onReview(submission.id, "approve")}>
                      通过
                    </button>
                    <button className="secondary-button compact" onClick={() => onReview(submission.id, "reject")}>
                      拒绝
                    </button>
                  </>
                ) : (
                  <span className={`submission-status ${submission.status}`}>
                    {submission.status === "approved" ? "已收录" : "已拒绝"}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function EncryptedBackupDialog({ mode, onClose, onExport, onImport, notify }) {
  const [passphrase, setPassphrase] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [processing, setProcessing] = useState(false);
  const exporting = mode === "export";

  async function submit(event) {
    event.preventDefault();
    if (passphrase.length < 12) {
      notify("备份密码至少需要 12 个字符");
      return;
    }
    if (exporting && passphrase !== confirmation) {
      notify("两次输入的备份密码不一致");
      return;
    }

    setProcessing(true);
    try {
      if (exporting) await onExport(passphrase);
      else await onImport(passphrase);
      onClose();
    } catch (error) {
      notify(error.message);
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && !processing && onClose()}
    >
      <section className="encrypted-backup-dialog" role="dialog" aria-modal="true" aria-labelledby="backup-dialog-title">
        <div className="dialog-header">
          <div>
            <span className="dialog-icon"><ShieldCheck size={20} /></span>
            <div>
              <h2 id="backup-dialog-title">{exporting ? "全量加密导出" : "恢复加密备份"}</h2>
              <p>
                {exporting
                  ? "备份包含站点、用户密码哈希和收藏关系。备份密码不会保存在服务器。"
                  : "恢复会合并用户和站点，并替换备份内用户的收藏、评论和点赞关系。完成后需要重新登录。"}
              </p>
            </div>
          </div>
          <button className="icon-button" type="button" onClick={onClose} disabled={processing} aria-label="关闭" title="关闭">
            <X size={18} />
          </button>
        </div>
        <form className="encrypted-backup-form" onSubmit={submit}>
          <label>
            备份密码
            <div className="secure-password-field">
              <input
                autoFocus
                type={showPassphrase ? "text" : "password"}
                value={passphrase}
                minLength={12}
                maxLength={200}
                autoComplete="new-password"
                onChange={(event) => setPassphrase(event.target.value)}
                required
              />
              <button
                className="icon-button"
                type="button"
                onClick={() => setShowPassphrase((value) => !value)}
                aria-label={showPassphrase ? "隐藏备份密码" : "显示备份密码"}
                title={showPassphrase ? "隐藏备份密码" : "显示备份密码"}
              >
                {showPassphrase ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>
          {exporting && (
            <label>
              确认备份密码
              <input
                type={showPassphrase ? "text" : "password"}
                value={confirmation}
                minLength={12}
                maxLength={200}
                autoComplete="new-password"
                onChange={(event) => setConfirmation(event.target.value)}
                required
              />
            </label>
          )}
          <div className="dialog-actions">
            <button className="secondary-button" type="button" onClick={onClose} disabled={processing}>
              取消
            </button>
            <button className="primary-button" type="submit" disabled={processing}>
              {exporting ? <Download size={18} /> : <Upload size={18} />}
              {processing ? "处理中..." : exporting ? "加密并下载" : "解密并恢复"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function CommentsPanel({ station, user, notify, onRequireLogin }) {
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api(`/api/stations/${station.id}/comments`)
      .then((data) => {
        if (alive) {
          setComments(data.comments);
          setLoading(false);
        }
      })
      .catch(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [station.id]);

  async function submit(event) {
    event.preventDefault();
    if (!text.trim()) return;
    setSubmitting(true);
    try {
      const data = await api(`/api/stations/${station.id}/comments`, {
        method: "POST",
        body: JSON.stringify({ content: text.trim() })
      });
      setComments((current) => [data.comment, ...current]);
      setText("");
      notify("评论已发布");
    } catch (error) {
      notify(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function remove(commentId) {
    try {
      await api(`/api/comments/${commentId}`, { method: "DELETE" });
      setComments((current) => current.filter((comment) => comment.id !== commentId));
      notify("评论已删除");
    } catch (error) {
      notify(error.message);
    }
  }

  return (
    <section className="panel-card comments-panel">
      <h2>
        <MessageSquare size={20} />
        用户评论
        <span className="comments-count">{comments.length}</span>
      </h2>
      {user ? (
        <form className="comment-form" onSubmit={submit}>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={`说说 ${station.name} 的使用体验...`}
            maxLength={1000}
            rows={3}
          />
          <button className="primary-button compact" type="submit" disabled={submitting || !text.trim()}>
            <Send size={16} />
            {submitting ? "发布中..." : "发布评论"}
          </button>
        </form>
      ) : (
        <div className="comment-login-hint">
          <button
            className="secondary-button compact"
            type="button"
            onClick={onRequireLogin}
          >
            <LogIn size={16} />
            登录后参与评论
          </button>
        </div>
      )}
      {loading ? (
        <p className="comments-loading">正在加载评论...</p>
      ) : comments.length === 0 ? (
        <p className="comments-empty">还没有评论，来抢沙发。</p>
      ) : (
        <div className="comment-list">
          {comments.map((comment) => {
            const canDelete = user && (user.role === "admin" || user.id === comment.userId);
            return (
              <div className="comment-item" key={comment.id}>
                <div className="comment-head">
                  <strong>{comment.userName}</strong>
                  <span>{formatRelativeTime(comment.createdAt)}</span>
                  {canDelete && (
                    <button
                      className="icon-button danger comment-delete"
                      type="button"
                      onClick={() => remove(comment.id)}
                      aria-label="删除评论"
                      title="删除评论"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
                <p>{comment.content}</p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function CompareTray({ stations, onOpen, onClear, onRemove }) {
  return (
    <div className="compare-tray" role="region" aria-label="对比栏">
      <div className="compare-tray-items">
        {stations.map((station) => (
          <button
            key={station.id}
            className="compare-chip"
            onClick={() => onRemove(station.id)}
            title={`移出对比：${station.name}`}
          >
            {station.name}
            <X size={14} />
          </button>
        ))}
      </div>
      <div className="compare-tray-actions">
        <button className="primary-button compact" onClick={onOpen} disabled={stations.length < 2}>
          <GitCompare size={16} />
          对比 {stations.length}
        </button>
        <button className="secondary-button compact" onClick={onClear}>
          清空
        </button>
      </div>
    </div>
  );
}

function CompareDialog({ stations, onClose, onRemove }) {
  const rows = [
    ["状态", (station) => (station.status === "online" ? "Online" : station.status === "degraded" ? "Degraded" : "Offline")],
    ["延迟", (station) => `${station.latency}ms`],
    ["30 天可用率", (station) => station.uptime || "-"],
    ["区域", (station) => station.region],
    ["接口形态", (station) => station.apiShape || "-"],
    ["综合评分", (station) => station.score],
    ["点赞", (station) => station.votes ?? 0],
    ["点击量", (station) => formatClickCount(station.clickCount)],
    ["价格", (station) => station.pricing || "-"],
    ["收录模型数", (station) => (station.models || []).length]
  ];

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <section
        className="encrypted-backup-dialog compare-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="compare-dialog-title"
      >
        <div className="dialog-header">
          <div>
            <span className="dialog-icon">
              <GitCompare size={20} />
            </span>
            <div>
              <h2 id="compare-dialog-title">站点对比</h2>
              <p>并排查看 {stations.length} 个站点的核心指标。</p>
            </div>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="关闭" title="关闭">
            <X size={18} />
          </button>
        </div>
        <div className="compare-table-wrap">
          <table className="compare-table">
            <thead>
              <tr>
                <th>指标</th>
                {stations.map((station) => (
                  <th key={station.id}>
                    <span className="compare-station-name">{station.name}</span>
                    <button
                      className="icon-button compare-remove"
                      type="button"
                      onClick={() => onRemove(station.id)}
                      aria-label={`移出 ${station.name}`}
                      title="移出对比"
                    >
                      <X size={14} />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, getValue]) => (
                <tr key={label}>
                  <th>{label}</th>
                  {stations.map((station) => (
                    <td key={station.id}>{getValue(station)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function SubmissionDialog({ boards, onClose, onSubmit, notify }) {
  const preferredBoard = boards.some((board) => board.slug === "official") ? "official" : boards[0]?.slug || "official";
  const [form, setForm] = useState({
    name: "",
    url: "",
    tagline: "",
    category: "",
    boardSlug: preferredBoard,
    contact: ""
  });
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await onSubmit(form);
      onClose();
    } catch (error) {
      notify(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && !submitting && onClose()}
    >
      <section
        className="encrypted-backup-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="submission-dialog-title"
      >
        <div className="dialog-header">
          <div>
            <span className="dialog-icon">
              <Plus size={20} />
            </span>
            <div>
              <h2 id="submission-dialog-title">投稿收录</h2>
              <p>推荐好用的 AI 站点，提交后由管理员审核收录，重复链接会被自动识别。</p>
            </div>
          </div>
          <button className="icon-button" type="button" onClick={onClose} disabled={submitting} aria-label="关闭" title="关闭">
            <X size={18} />
          </button>
        </div>
        <form className="encrypted-backup-form" onSubmit={submit}>
          <label>
            站点名称
            <input
              autoFocus
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
            />
          </label>
          <label>
            站点链接
            <input
              type="url"
              placeholder="https://..."
              value={form.url}
              onChange={(event) => setForm({ ...form, url: event.target.value })}
              required
            />
          </label>
          <label>
            一句话介绍
            <input
              value={form.tagline}
              onChange={(event) => setForm({ ...form, tagline: event.target.value })}
              placeholder="用一句话介绍这个站点"
            />
          </label>
          <div className="admin-form-row">
            <label>
              分类
              <input
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
                placeholder="例如：AI 助手"
              />
            </label>
            <label>
              建议板块
              <select
                value={form.boardSlug}
                onChange={(event) => setForm({ ...form, boardSlug: event.target.value })}
              >
                {boards.map((board) => (
                  <option key={board.slug} value={board.slug}>
                    {board.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            联系方式（选填）
            <input
              value={form.contact}
              onChange={(event) => setForm({ ...form, contact: event.target.value })}
              placeholder="邮箱或其他联系方式"
            />
          </label>
          <div className="dialog-actions">
            <button className="secondary-button" type="button" onClick={onClose} disabled={submitting}>
              取消
            </button>
            <button className="primary-button" type="submit" disabled={submitting}>
              <Send size={18} />
              {submitting ? "提交中..." : "提交投稿"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function AdminInput({ label, value, onChange, type = "text", required = false }) {
  return (
    <label>
      {label}
      <input type={type} value={value} required={required} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function AdminSelect({ label, value, options, onChange }) {
  const normalizedOptions = options.map((option) =>
    typeof option === "string" ? { value: option, label: option } : option
  );
  return (
    <label>
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {normalizedOptions.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function AdminTextarea({ label, value, onChange }) {
  return (
    <label>
      {label}
      <textarea value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function ModelLinksEditor({ items, onChange }) {
  function updateItem(index, field, value) {
    onChange(items.map((item, itemIndex) => (itemIndex === index ? { ...item, [field]: value } : item)));
  }

  return (
    <fieldset className="model-links-editor">
      <legend>模型官网</legend>
      <div className="model-links-list">
        {items.map((item, index) => (
          <div className="model-link-row" key={index}>
            <input
              value={item.name}
              placeholder="模型名称"
              aria-label={`模型名称 ${index + 1}`}
              required
              onChange={(event) => updateItem(index, "name", event.target.value)}
            />
            <input
              type="url"
              value={item.url}
              placeholder="https://official.example.com"
              aria-label={`模型官网地址 ${index + 1}`}
              required
              onChange={(event) => updateItem(index, "url", event.target.value)}
            />
            <button
              className="icon-button danger"
              type="button"
              aria-label={`删除模型官网 ${index + 1}`}
              title="删除模型官网"
              onClick={() => onChange(items.filter((_, itemIndex) => itemIndex !== index))}
            >
              <Trash2 size={17} />
            </button>
          </div>
        ))}
      </div>
      <button
        className="secondary-button compact model-link-add"
        type="button"
        onClick={() => onChange([...items, { name: "", url: "" }])}
      >
        <Plus size={17} />
        添加模型官网
      </button>
    </fieldset>
  );
}

function EmptyState({ title, action, onAction }) {
  return (
    <div className="empty-state">
      <Search size={34} />
      <h2>{title}</h2>
      <button className="primary-button" onClick={onAction}>
        {action}
      </button>
    </div>
  );
}

function downloadJsonFile(data, filename) {
  downloadTextFile(JSON.stringify(data, null, 2), filename, "application/json;charset=utf-8");
}

function downloadTextFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function createRandomString(byteLength) {
  const bytes = new Uint8Array(byteLength);
  window.crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

async function createCodeChallenge(verifier) {
  const data = new TextEncoder().encode(verifier);
  const digest = await window.crypto.subtle.digest("SHA-256", data);
  return base64UrlEncode(new Uint8Array(digest));
}

function base64UrlEncode(bytes) {
  let text = "";
  bytes.forEach((byte) => {
    text += String.fromCharCode(byte);
  });
  return window.btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function splitList(value) {
  return String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function formatDateShort(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "未知日期";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatClickCount(value) {
  return Number(value || 0).toLocaleString("zh-CN");
}

function getCheckinLabel(station) {
  if (!station.supportsCheckin) return "不支持签到领额度";
  return station.checkinQuota ? `支持签到领额度：${station.checkinQuota}` : "支持签到领额度";
}

function formatRelativeTime(value) {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "未知时间";
  const diffSeconds = Math.max(Math.floor((Date.now() - timestamp) / 1000), 0);
  if (diffSeconds < 60) return `${diffSeconds} 秒前`;
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} 分钟前`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} 小时前`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} 天前`;
}

createRoot(document.getElementById("root")).render(<App />);
