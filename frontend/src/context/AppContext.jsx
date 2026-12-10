import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import {
  projectApi,
  profileApi,
  setAiLimitHandler
} from "../services/api";

// Messages without an explicit type are classified by wording.
const ERROR_WORDS = /fail|unable|error|invalid|denied|cannot|could not|couldn't|not found|not configured|mismatch|expired|incorrect|rejected|limit reached/i;
const WARNING_WORDS = /^(please|enter|select|wait)|required|must /i;

export const inferToastType = message =>
  ERROR_WORDS.test(message) ? "error" : WARNING_WORDS.test(message) ? "warning" : "success";

const AppContext = createContext(null);

// A project is owned when the backend role is OWNER (or missing for legacy data).
export const isProjectOwner = project =>
  !project?.role || project.role === "OWNER";

// Owned project that the owner has shared with at least one collaborator.
export const isSharedWithOthers = project =>
  isProjectOwner(project) && Number(project?.collaboratorCount || 0) > 0;

// Sort projects by creation date, newest first
const sortProjectsNewestFirst = (items) => {
  if (!Array.isArray(items)) return [];

  return [...items].sort((a, b) => {
    const dateA = new Date(a.createdAt || 0).getTime();
    const dateB = new Date(b.createdAt || 0).getTime();

    return dateB - dateA;
  });
};

export function AppProvider({ children }) {
  const [user, setUser] = useState(() =>
    JSON.parse(localStorage.getItem("ca_user") || "null")
  );

  const [projects, setProjects] = useState([]);
  const [toasts, setToasts] = useState([]);
  const toastId = useRef(0);

  // Pending AI limit prompt: { code, message, resolve, reject }
  const [aiLimit, setAiLimit] = useState(null);
  // Persistent notice after the user skipped the prompt: { code }
  const [limitNotice, setLimitNotice] = useState(() =>
    JSON.parse(localStorage.getItem("ca_limit_notice") || "null")
  );

  const aiLimitRef = useRef(null);

  useEffect(() => {
    setAiLimitHandler((code, message) =>
      new Promise((resolve, reject) => {
        // One dialog at a time; parallel requests wait on the same answer.
        if (aiLimitRef.current) {
          aiLimitRef.current.waiters.push({ resolve, reject });
          return;
        }
        aiLimitRef.current = { code, message, waiters: [{ resolve, reject }] };
        setAiLimit(aiLimitRef.current);
      })
    );
    return () => setAiLimitHandler(null);
  }, []);

  const settleAiLimit = useCallback(saved => {
    const current = aiLimitRef.current;
    aiLimitRef.current = null;
    setAiLimit(null);
    if (!current) return;

    current.waiters.forEach(waiter =>
      saved ? waiter.resolve() : waiter.reject("skipped")
    );

    if (!saved) {
      const notice = { code: current.code };
      localStorage.setItem("ca_limit_notice", JSON.stringify(notice));
      setLimitNotice(notice);
    }
  }, []);

  const clearLimitNotice = useCallback(codes => {
    setLimitNotice(current => {
      if (!current || (codes && !codes.includes(current.code))) return current;
      localStorage.removeItem("ca_limit_notice");
      return null;
    });
  }, []);

  useEffect(() => {
    let active = true;

    const token = localStorage.getItem("ca_token");

    if (!token || !user) {
      setProjects([]);
      return;
    }

    // Load latest user profile
    profileApi.get()
      .then(profile => {
        if (!active) return;

        const updatedUser = {
          ...user,
          name: profile.name,
          email: profile.email
        };

        if (
          user.name !== updatedUser.name ||
          user.email !== updatedUser.email
        ) {
          setUser(updatedUser);

          localStorage.setItem(
            "ca_user",
            JSON.stringify(updatedUser)
          );
        }
      })
      .catch(error => {
        console.error(
          "Failed to load user profile:",
          error
        );
      });

    // Load projects from backend
    projectApi.list()
      .then(response => {
        if (!active) return;

        const result =
          response?.data?.data ??
          response?.data;

        if (Array.isArray(result)) {
          setProjects(sortProjectsNewestFirst(result));
        } else if (Array.isArray(result?.content)) {
          setProjects(
            sortProjectsNewestFirst(result.content)
          );
        } else {
          setProjects([]);
        }
      })
      .catch(error => {
        if (!active) return;

        console.error(
          "Failed to load projects:",
          error
        );

        setProjects([]);
      });

    return () => {
      active = false;
    };
  }, [user]);

  // notify(message, type?) — type: "success" | "error" | "warning"; inferred when omitted.
  const notify = useCallback((message, type) => {
    if (!message) return;
    const id = ++toastId.current;
    const text = String(message);
    setToasts(current => [
      ...current.slice(-2),
      { id, message: text, type: type || inferToastType(text) }
    ]);
    window.setTimeout(() => {
      setToasts(current => current.filter(item => item.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback(id => {
    setToasts(current => current.filter(item => item.id !== id));
  }, []);

  const reloadProjects = useCallback(async () => {
    if (!localStorage.getItem("ca_token")) return;
    try {
      const response = await projectApi.list();
      const result = response?.data?.data ?? response?.data;
      if (Array.isArray(result)) {
        setProjects(sortProjectsNewestFirst(result));
      } else if (Array.isArray(result?.content)) {
        setProjects(sortProjectsNewestFirst(result.content));
      }
    } catch (error) {
      console.error("Failed to refresh projects:", error);
    }
  }, []);

  const ownedProjects = useMemo(
    () => (Array.isArray(projects) ? projects : []).filter(isProjectOwner),
    [projects]
  );

  const logout = () => {
    localStorage.removeItem("ca_token");
    localStorage.removeItem("ca_user");
    localStorage.removeItem("ca_limit_notice");
    setLimitNotice(null);

    setUser(null);
    setProjects([]);
  };

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        projects,
        setProjects,
        ownedProjects,
        reloadProjects,
        toasts,
        notify,
        dismissToast,
        aiLimit,
        settleAiLimit,
        limitNotice,
        clearLimitNotice,
        logout
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export const useApp = () => useContext(AppContext);