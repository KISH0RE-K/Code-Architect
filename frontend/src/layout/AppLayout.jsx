
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import {
  Bell,
  ChevronDown,
  LogOut,
  User,
  Check,
  CheckCheck,
  X,
  Clock,
  LifeBuoy,
  RefreshCw,
  Trash2
} from "lucide-react";

import Sidebar from "./Sidebar";
import { LimitNotice } from "../components/AiLimitDialog";
import { useApp } from "../context/AppContext";
import { notificationApi, projectApi } from "../services/api";

export default function AppLayout({ children }) {
  const { user, logout, reloadProjects } = useApp();

  const location = useLocation();
  const navigate = useNavigate();

  const [profileOpen, setProfileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [markingAllAsRead, setMarkingAllAsRead] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [clearingNotifications, setClearingNotifications] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [deletingNotificationIds, setDeletingNotificationIds] = useState([]);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const profileRef = useRef(null);
  const notificationRef = useRef(null);

  const unreadCount = notifications.filter(
    item => !item.read
  ).length;

  // Load notifications
  const loadNotifications = useCallback(async () => {
    if (!localStorage.getItem("ca_token")) return;

    try {
      setLoadingNotifications(true);
      setNotificationError("");

      const response = await notificationApi.refresh();

      const result = Array.isArray(response)
        ? response
        : response?.data ?? response?.content;

      if (!Array.isArray(result)) {
        throw new Error("Invalid notifications response.");
      }

      setNotifications(result);
    } catch (error) {
      console.error("Notification loading failed:", error);

      setNotificationError(
        error?.response?.data?.message ||
        error?.message ||
        "Unable to load notifications. Please try again."
      );
    } finally {
      setLoadingNotifications(false);
    }
  }, []);

  // Initial load and automatic refresh
  useEffect(() => {
    loadNotifications();

    const interval = window.setInterval(() => {
      loadNotifications();
    }, 20000);

    return () => window.clearInterval(interval);
  }, [loadNotifications]);

  // Close dropdowns when clicking outside
  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target)
      ) {
        setProfileOpen(false);
      }

      if (
        notificationRef.current &&
        !notificationRef.current.contains(event.target)
      ) {
        setNotificationsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  // Logout
  const handleLogout = () => {
    setProfileOpen(false);
    setLogoutDialogOpen(true);
  };

  const confirmLogout = () => {
    setLogoutDialogOpen(false);
    logout();
    navigate("/login", { replace: true });
  };

  // Mark individual notification as read
  const markAsRead = async (id) => {
    try {
      await notificationApi.markRead(id);

      setNotifications(previous =>
        previous.map(item =>
          String(item.id) === String(id)
            ? { ...item, read: true }
            : item
        )
      );

      return true;
    } catch (error) {
      console.error("Unable to mark notification as read:", error);

      setNotificationError(
        error?.response?.data?.message ||
        "Unable to update notification."
      );

      return false;
    }
  };

  // Mark all notifications as read
  const markAllAsRead = async () => {
    if (!unreadCount || markingAllAsRead) return;

    try {
      setMarkingAllAsRead(true);
      setNotificationError("");

      await notificationApi.markAllRead();

      setNotifications(previous =>
        previous.map(item => ({
          ...item,
          read: true
        }))
      );
    } catch (error) {
      console.error("Unable to mark all notifications as read:", error);

      setNotificationError(
        error?.response?.data?.message ||
        "Unable to mark all notifications as read."
      );
    } finally {
      setMarkingAllAsRead(false);
    }
  };

  // Clear all notifications
  const clearAllNotifications = async () => {
    if (
      notifications.length === 0 ||
      clearingNotifications
    ) {
      return false;
    }

    try {
      setClearingNotifications(true);
      setNotificationError("");

      await notificationApi.clearAll();

      setNotifications([]);
      setDeletingNotificationIds([]);
      setShowClearConfirm(false);

      return true;
    } catch (error) {
      console.error("Unable to clear notifications:", error);

      setNotificationError(
        error?.response?.data?.message ||
        "Unable to clear notifications. Please try again."
      );

      return false;
    } finally {
      setClearingNotifications(false);
    }
  };

  // Delete individual notification
  const removeNotification = async (event, id) => {
    event.stopPropagation();

    if (
      deletingNotificationIds.some(
        itemId => String(itemId) === String(id)
      )
    ) {
      return;
    }

    try {
      setDeletingNotificationIds(previous => [
        ...previous,
        id
      ]);

      setNotificationError("");

      await notificationApi.remove(id);

      setNotifications(previous =>
        previous.filter(
          item => String(item.id) !== String(id)
        )
      );
    } catch (error) {
      console.error("Unable to delete notification:", error);

      setNotificationError(
        error?.response?.data?.message ||
        "Unable to delete this notification."
      );
    } finally {
      setDeletingNotificationIds(previous =>
        previous.filter(
          itemId => String(itemId) !== String(id)
        )
      );
    }
  };

  // Answer a project invitation directly from the bell
  const respondToInvite = async (event, item, accept) => {
    event.stopPropagation();
    try {
      if (accept) await projectApi.acceptInvitation(item.projectId);
      else await projectApi.declineInvitation(item.projectId);
      await notificationApi.remove(item.id);
      setNotifications(previous => previous.filter(entry => entry.id !== item.id));
      if (accept) {
        await reloadProjects();
        setNotificationsOpen(false);
        navigate(`/projects/${item.projectId}`);
      }
    } catch (error) {
      setNotificationError(
        error.response?.data?.message || "Unable to answer this invitation."
      );
    }
  };

  // Open notification
  const openNotification = async (item) => {
    try {
      setNotificationError("");

      if (!item.read) {
        const success = await markAsRead(item.id);

        if (!success) return;
      }

      setNotificationsOpen(false);

      if (
        typeof item.targetUrl === "string" &&
        item.targetUrl.startsWith("/") &&
        !item.targetUrl.startsWith("//")
      ) {
        navigate(item.targetUrl);
        return;
      }

      if (item.title === "Project invitation") {
        navigate("/projects");
        return;
      }

      if (item.projectId != null) {
        navigate(`/projects/${item.projectId}/workspace`);
        return;
      }

      setNotificationsOpen(true);

      setNotificationError(
        "This notification does not have a linked destination."
      );
    } catch (error) {
      console.error("Unable to open notification:", error);

      setNotificationError(
        "Unable to open this notification. Please try again."
      );
    }
  };

  // Format notification time
  const formatTime = (value) => {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleString([], {
      dateStyle: "medium",
      timeStyle: "short"
    });
  };

  return (
    <div className="app-shell">

      <Sidebar />

      <main className="main-area">

        <header className="topbar">

          <div className="crumb">
            Workspace
            <span>/</span>
            <b>
              {location.pathname.split("/")[1]
                ?.replaceAll("-", " ") || "Dashboard"}
            </b>
          </div>

          <div className="top-actions">

            {/* Notifications */}
            <div
              className="header-dropdown"
              ref={notificationRef}
            >

              <button
                type="button"
                className="icon-button"
                onClick={() => {
                  setNotificationsOpen(value => !value);
                  setProfileOpen(false);

                  if (!notificationsOpen) {
                    loadNotifications();
                  }
                }}
                aria-label="Notifications"
                title="Notifications"
              >
                <Bell size={18} />

                {unreadCount > 0 && (
                  <span className="notification-count">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="header-dropdown-panel notification-panel">

                  <div className="dropdown-heading">
                    <div>
                      <h3>Notifications</h3>
                      <small>
                        {unreadCount} unread activity logs
                      </small>
                    </div>

                    <button
                      type="button"
                      className="dropdown-close"
                      onClick={() => setNotificationsOpen(false)}
                      aria-label="Close notifications"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {/* Notification toolbar */}
                  <div className="notification-toolbar">

                    <button
                      type="button"
                      className="notification-toolbar-button"
                      onClick={loadNotifications}
                      disabled={loadingNotifications}
                      title="Refresh notifications"
                    >
                      <RefreshCw
                        size={15}
                        className={
                          loadingNotifications
                            ? "notification-spin"
                            : ""
                        }
                      />
                      Refresh
                    </button>

                    <button
                      type="button"
                      className="notification-toolbar-button"
                      onClick={markAllAsRead}
                      disabled={
                        unreadCount === 0 ||
                        markingAllAsRead
                      }
                      title="Mark all notifications as read"
                    >
                      <CheckCheck
                        size={16}
                        className={
                          markingAllAsRead
                            ? "notification-spin"
                            : ""
                        }
                      />
                      {markingAllAsRead ? "Marking..." : "Mark all"}
                    </button>

                    <button
                      type="button"
                      className="notification-toolbar-button danger"
                      onClick={() => setShowClearConfirm(true)}
                      disabled={
                        notifications.length === 0 ||
                        clearingNotifications
                      }
                      title="Clear all notifications"
                    >
                      <Trash2 size={15} />
                      Clear All
                    </button>

                  </div>

                  {/* Error message */}
                  {notificationError && (
                    <div
                      className="notification-error"
                      role="alert"
                    >
                      <span>{notificationError}</span>

                      <button
                        type="button"
                        onClick={() => setNotificationError("")}
                        aria-label="Dismiss error"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}

                  {/* Notification list */}
                  <div className="notification-list">

                    {loadingNotifications &&
                    notifications.length === 0 ? (

                      <div className="notification-empty">
                        <RefreshCw
                          size={22}
                          className="notification-spin"
                        />
                        <b>Loading notifications...</b>
                      </div>

                    ) : notifications.length === 0 ? (

                      <div className="notification-empty">
                        <Bell size={26} />
                        <b>No activity yet</b>
                        <small>
                          Project activity and system events
                          will appear here.
                        </small>
                      </div>

                    ) : (

                      notifications.map(item => (
                        <div
                          key={item.id}
                          className={`notification-item ${
                            item.read ? "" : "unread"
                          }`}
                        >

                          <button
                            type="button"
                            className="notification-open-button"
                            onClick={() => openNotification(item)}
                            title="Open related project"
                          >
                            <span className="notification-icon">
                              <Clock size={16} />
                            </span>

                            <span className="notification-content">
                              <b>{item.title}</b>

                              <span className="notification-message">
                                {item.message}
                              </span>

                              {item.projectName && (
                                <small>
                                  Project: {item.projectName}
                                </small>
                              )}

                              <time>
                                {formatTime(item.createdAt)}
                              </time>
                            </span>
                          </button>

                          {item.title === "Project invitation" && item.projectId != null && (
                            <span className="notification-invite-actions">
                              <button
                                type="button"
                                className="notification-toolbar-button"
                                onClick={event => respondToInvite(event, item, true)}
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                className="notification-toolbar-button danger"
                                onClick={event => respondToInvite(event, item, false)}
                              >
                                Decline
                              </button>
                            </span>
                          )}

                          {!item.read && (
                            <button
                              type="button"
                              className="notification-read-button"
                              title="Mark as read"
                              aria-label="Mark notification as read"
                              onClick={(event) => {
                                event.stopPropagation();
                                markAsRead(item.id);
                              }}
                            >
                              <Check size={15} />
                            </button>
                          )}

                          <button
                            type="button"
                            className="notification-dismiss-button"
                            title="Remove notification"
                            aria-label={`Remove ${
                              item.title || "notification"
                            }`}
                            disabled={deletingNotificationIds.some(
                              id => String(id) === String(item.id)
                            )}
                            onClick={(event) =>
                              removeNotification(event, item.id)
                            }
                          >
                            {deletingNotificationIds.some(
                              id => String(id) === String(item.id)
                            ) ? (
                              <RefreshCw
                                size={14}
                                className="notification-spin"
                              />
                            ) : (
                              <X size={16} />
                            )}
                          </button>

                        </div>
                      ))
                    )}

                  </div>
                </div>
              )}
            </div>

            {/* Profile dropdown */}
            <div
              className="header-dropdown"
              ref={profileRef}
            >

              <button
                type="button"
                className="user-menu"
                onClick={() => {
                  setProfileOpen(value => !value);
                  setNotificationsOpen(false);
                }}
              >
                <i>
                  {(user?.name || "U")
                    .charAt(0)
                    .toUpperCase()}
                </i>

                <span>
                  {user?.name || "User"}
                </span>

                <ChevronDown size={14} />
              </button>

              {profileOpen && (
                <div className="header-dropdown-panel profile-dropdown">

                  <div className="profile-dropdown-user">
                    <i>
                      {(user?.name || "U")
                        .charAt(0)
                        .toUpperCase()}
                    </i>

                    <div>
                      <b>{user?.name || "User"}</b>
                      <small>
                        {user?.email || "Workspace account"}
                      </small>
                    </div>
                  </div>

                  <div className="dropdown-divider" />

                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate("/settings");
                    }}
                  >
                    <User size={16} />
                    Account Settings
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate("/help");
                    }}
                  >
                    <LifeBuoy size={16} />
                    Help & Support
                  </button>

                  <div className="dropdown-divider" />

                  <button
                    type="button"
                    className="logout-dropdown-button"
                    onClick={handleLogout}
                  >
                    <LogOut size={16} />
                    Logout
                  </button>

                </div>
              )}
            </div>

          </div>
        </header>

        <LimitNotice />

        <div className="page-content">
          {children}
        </div>

      </main>

      {/* Clear all confirmation dialog */}
      {showClearConfirm && (
        <div
          className="notification-confirm-overlay"
          onClick={() => {
            if (!clearingNotifications) {
              setShowClearConfirm(false);
            }
          }}
        >
          <div
            className="notification-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-notifications-title"
            onClick={event => event.stopPropagation()}
          >
            <div className="notification-confirm-icon">
              <Trash2 size={22} />
            </div>

            <h3 id="clear-notifications-title">
              Clear all notifications?
            </h3>

            <p>
              Are you sure you want to delete all notifications?
              This action cannot be undone.
            </p>

            <div className="notification-confirm-actions">

              <button
                type="button"
                className="notification-cancel-button"
                onClick={() => setShowClearConfirm(false)}
                disabled={clearingNotifications}
              >
                Cancel
              </button>

              <button
                type="button"
                className="notification-delete-button"
                onClick={clearAllNotifications}
                disabled={clearingNotifications}
              >
                {clearingNotifications
                  ? "Clearing..."
                  : "Yes, Clear All"}
              </button>

            </div>
          </div>
        </div>
      )}

      {/* Logout confirmation dialog */}
      {logoutDialogOpen && (
        <div
          className="logout-modal-overlay"
          onClick={() => setLogoutDialogOpen(false)}
        >
          <div
            className="logout-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-title"
            onClick={event => event.stopPropagation()}
          >
            <div className="logout-modal-icon">
              <LogOut size={25} />
            </div>

            <h2 id="logout-title">
              Confirm Logout
            </h2>

            <p>
              Are you sure you want to log out of Code Architect?
            </p>

            <div className="logout-modal-actions">

              <button
                type="button"
                className="cancel-logout"
                onClick={() => setLogoutDialogOpen(false)}
              >
                Cancel
              </button>

              <button
                type="button"
                className="confirm-logout"
                onClick={confirmLogout}
              >
                Yes, Logout
              </button>

            </div>
          </div>
        </div>
      )}

    </div>
  );
}
