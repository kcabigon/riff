"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import StatCard from "./StatCard";
import RiffStatusBar from "./RiffStatusBar";
import FounderBroadcastSection from "./FounderBroadcastSection";

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  joined: string;
  onboarded: boolean;
  emailNotifications: boolean;
  emailMarketing: boolean;
  pieceCount: number;
  clubCount: number;
  lastLogin: string | null;
  lastActive: { at: string; kind: string } | null;
  lastNotification: { at: string; label: string } | null;
}

interface AdminDashboardProps {
  generatedAt: string;
  currentAdminEmail: string;
  replyTo: string | null;
  overview: {
    users: number;
    onboarded: number;
    clubs: number;
    riffs: number;
    pieces: number;
    comments: number;
    totalWords: number;
  };
  riffsByStatus: {
    draft: number;
    active: number;
    revealed: number;
    completed: number;
  };
  users: AdminUserRow[];
  topClubs: Array<{
    id: string;
    name: string;
    members: number;
    riffs: number;
  }>;
  weeklyWriting: { pieces: number; words: number };
}

type UserFilter = "all" | "quiet14" | "quiet30" | "pending";
type SortField =
  | "name"
  | "joined"
  | "lastLogin"
  | "lastActive"
  | "lastNotification";

const DAY_MS = 24 * 60 * 60 * 1000;

function timeAgo(dateStr: string, nowMs: number): string {
  const diff = nowMs - new Date(dateStr).getTime();
  if (diff < 60_000) return "just now";
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function toTimestamp(iso: string | null | undefined): number {
  return iso ? new Date(iso).getTime() : 0;
}

export default function AdminDashboard({
  generatedAt,
  currentAdminEmail,
  replyTo,
  overview,
  riffsByStatus,
  users,
  topClubs,
  weeklyWriting,
}: AdminDashboardProps) {
  const nowMs = new Date(generatedAt).getTime();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<UserFilter>("all");
  const [sortField, setSortField] = useState<SortField>("joined");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [copyStatus, setCopyStatus] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [searchFocused, setSearchFocused] = useState(false);
  const [customBroadcastIds, setCustomBroadcastIds] = useState<string[] | null>(
    null
  );
  const broadcastRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const conversionRate =
    overview.users > 0
      ? Math.round((overview.onboarded / overview.users) * 100)
      : 0;

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();

    const list = users.filter((u) => {
      if (
        q &&
        !u.name.toLowerCase().includes(q) &&
        !u.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (filter === "pending") return !u.onboarded;
      if (filter === "quiet14") {
        const last = toTimestamp(u.lastActive?.at ?? u.lastLogin);
        return last === 0 || nowMs - last >= 14 * DAY_MS;
      }
      if (filter === "quiet30") {
        const last = toTimestamp(u.lastActive?.at ?? u.lastLogin);
        return last === 0 || nowMs - last >= 30 * DAY_MS;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortField === "name") {
        const cmp = a.name.localeCompare(b.name);
        return sortDir === "asc" ? cmp : -cmp;
      }
      const getVal = (row: AdminUserRow) => {
        if (sortField === "joined") return toTimestamp(row.joined);
        if (sortField === "lastLogin") return toTimestamp(row.lastLogin);
        if (sortField === "lastActive") return toTimestamp(row.lastActive?.at);
        return toTimestamp(row.lastNotification?.at);
      };
      const diff = getVal(a) - getVal(b);
      return sortDir === "asc" ? diff : -diff;
    });

    return list;
  }, [users, search, filter, sortField, sortDir, nowMs]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortField(field);
      // Name defaults A→Z; dates default newest→oldest
      setSortDir(field === "name" ? "asc" : "desc");
    }
  };

  const emailableFilteredUsers = useMemo(
    () => filteredUsers.filter((u) => u.emailMarketing),
    [filteredUsers]
  );

  const broadcastableFilteredUsers = useMemo(
    () => filteredUsers.filter((u) => u.onboarded && u.emailMarketing),
    [filteredUsers]
  );

  const handleEmailFiltered = () => {
    if (broadcastableFilteredUsers.length === 0) return;
    setCustomBroadcastIds(broadcastableFilteredUsers.map((u) => u.id));
    broadcastRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const handleCopyEmails = async () => {
    const emails = emailableFilteredUsers.map((u) => u.email).join(", ");
    if (!emails) return;
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    try {
      await navigator.clipboard.writeText(emails);
      setCopyStatus(`Copied ${emailableFilteredUsers.length}`);
    } catch {
      setCopyStatus("Couldn't copy");
    }
    copyTimerRef.current = setTimeout(() => setCopyStatus(null), 2000);
  };

  const filterCounts = useMemo(() => {
    let quiet14 = 0;
    let quiet30 = 0;
    let pending = 0;
    for (const u of users) {
      if (!u.onboarded) pending++;
      const last = toTimestamp(u.lastActive?.at ?? u.lastLogin);
      if (last === 0 || nowMs - last >= 14 * DAY_MS) quiet14++;
      if (last === 0 || nowMs - last >= 30 * DAY_MS) quiet30++;
    }
    return { all: users.length, quiet14, quiet30, pending };
  }, [users, nowMs]);

  const sortIndicator = (field: SortField) => {
    if (sortField !== field) return "";
    return sortDir === "asc" ? " ↑" : " ↓";
  };

  const tableGridColumns = "minmax(210px, 1.4fr) 105px 115px 140px 155px 84px";

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#FFFFFF" }}>
      <style>{`
        .admin-focusable:focus-visible {
          outline: 3px solid #00ff66;
          outline-offset: 2px;
        }
        .admin-user-link:hover {
          text-decoration: underline;
        }
      `}</style>
      {/* Header — matches Riff's real navbar lockup */}
      <header
        style={{
          minHeight: "70px",
          backgroundColor: "#000000",
          padding: "12px 24px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px 16px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <Link
            href="/home"
            className="admin-focusable"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              textDecoration: "none",
            }}
          >
            <Image
              src="/images/landing/riff_logo.svg"
              alt="Riff"
              width={55}
              height={36}
              priority
            />
            <span
              style={{
                fontFamily: "var(--font-playfair)",
                fontSize: "32px",
                fontWeight: 900,
                fontStyle: "italic",
                color: "#FFFFFF",
                lineHeight: 1,
              }}
            >
              Riff
            </span>
          </Link>
          <span
            style={{
              fontFamily: "var(--font-dm-sans)",
              fontSize: "11px",
              fontWeight: 700,
              color: "#000000",
              backgroundColor: "#00FF66",
              padding: "4px 10px",
              letterSpacing: "0.06em",
              textTransform: "uppercase",
            }}
          >
            Admin
          </span>
        </div>
        <span
          style={{
            fontFamily: "var(--font-dm-sans)",
            fontSize: "12px",
            fontWeight: 300,
            color: "#CCCCCC",
            whiteSpace: "nowrap",
          }}
        >
          {new Date(generatedAt).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
        </span>
      </header>

      {/* Content */}
      <div
        style={{
          maxWidth: "1000px",
          margin: "0 auto",
          padding: "32px 24px 64px",
          display: "flex",
          flexDirection: "column",
          gap: "48px",
        }}
      >
        {/* Overview Stats Grid */}
        <section>
          <h1
            style={{
              fontFamily: "var(--font-dm-serif-text)",
              fontSize: "32px",
              fontWeight: 400,
              color: "#000000",
              margin: "0 0 24px 0",
            }}
          >
            Overview
          </h1>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
              gap: "16px",
            }}
          >
            <StatCard
              label="Users"
              value={overview.users}
              accent="#00FF66"
              detail={`${overview.onboarded} onboarded (${conversionRate}%)`}
            />
            <StatCard label="Clubs" value={overview.clubs} accent="#01EFFC" />
            <StatCard label="Riffs" value={overview.riffs} accent="#EECF01" />
            <StatCard label="Pieces" value={overview.pieces} accent="#FF6B35" />
            <StatCard
              label="Comments"
              value={overview.comments}
              accent="#C01582"
            />
            <StatCard
              label="Words Written"
              value={overview.totalWords}
              accent="#955CB5"
              format
            />
          </div>
        </section>

        {/* Riff Pipeline */}
        <section>
          <h2
            style={{
              fontFamily: "var(--font-dm-serif-text)",
              fontSize: "24px",
              fontWeight: 400,
              color: "#000000",
              margin: "0 0 24px 0",
            }}
          >
            Riff Pipeline
          </h2>
          <RiffStatusBar statuses={riffsByStatus} total={overview.riffs} />
        </section>

        {/* Two-column layout: Top Clubs + New Pieces in the Last 7 Days */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(min(400px, 100%), 1fr))",
            gap: "32px",
          }}
        >
          {/* Top Clubs */}
          <section>
            <h2
              style={{
                fontFamily: "var(--font-dm-serif-text)",
                fontSize: "24px",
                fontWeight: 400,
                color: "#000000",
                margin: "0 0 24px 0",
              }}
            >
              Top Clubs
            </h2>
            <div
              style={{
                border: "2px solid #000000",
                overflow: "hidden",
              }}
            >
              {topClubs.map((club, i) => (
                <div
                  key={club.id}
                  style={{
                    padding: "16px 20px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    borderBottom:
                      i < topClubs.length - 1 ? "1px solid #E6E6E6" : undefined,
                  }}
                >
                  <span
                    style={{
                      fontFamily: "var(--font-dm-sans)",
                      fontSize: "16px",
                      fontWeight: 300,
                      color: "#000000",
                    }}
                  >
                    {club.name}
                  </span>
                  <div style={{ display: "flex", gap: "16px" }}>
                    <span
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "12px",
                        fontWeight: 700,
                        color: "#000000",
                        backgroundColor: "#01EFFC",
                        padding: "2px 8px",
                      }}
                    >
                      {club.members} members
                    </span>
                    <span
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "12px",
                        fontWeight: 700,
                        color: "#000000",
                        backgroundColor: "#EECF01",
                        padding: "2px 8px",
                      }}
                    >
                      {club.riffs} riffs
                    </span>
                  </div>
                </div>
              ))}
              {topClubs.length === 0 && (
                <div
                  style={{
                    padding: "24px 20px",
                    fontFamily: "var(--font-dm-sans)",
                    fontSize: "14px",
                    fontWeight: 300,
                    color: "#808080",
                    textAlign: "center",
                  }}
                >
                  No clubs yet
                </div>
              )}
            </div>
          </section>

          {/* New Pieces in the Last 7 Days */}
          <section>
            <h2
              style={{
                fontFamily: "var(--font-dm-serif-text)",
                fontSize: "24px",
                fontWeight: 400,
                color: "#000000",
                margin: "0 0 24px 0",
              }}
            >
              New Pieces in the Last 7 Days
            </h2>
            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(auto-fit, minmax(min(160px, 100%), 1fr))",
                gap: "24px",
              }}
            >
              <StatCard
                label="Pieces started"
                value={weeklyWriting.pieces}
                accent="#FF6B35"
              />
              <StatCard
                label="Words in those pieces"
                value={weeklyWriting.words}
                accent="#955CB5"
                format
              />
            </div>
          </section>
        </div>

        {/* All Users */}
        <section>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: "12px",
              marginBottom: "16px",
            }}
          >
            <h2
              style={{
                fontFamily: "var(--font-dm-serif-text)",
                fontSize: "24px",
                fontWeight: 400,
                color: "#000000",
                margin: 0,
              }}
            >
              All Users ({users.length})
            </h2>
            <span
              style={{
                fontFamily: "var(--font-dm-sans)",
                fontSize: "12px",
                fontWeight: 300,
                color: "#808080",
              }}
            >
              Showing {filteredUsers.length} of {users.length} &middot; Last
              Login = magic link sign-in
            </span>
          </div>

          {/* Search, filters & Copy emails */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              marginBottom: "16px",
            }}
          >
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              placeholder="Search name or email..."
              aria-label="Search users"
              style={{
                flex: "1 1 220px",
                maxWidth: "300px",
                padding: "8px 12px",
                fontFamily: "var(--font-dm-sans)",
                fontSize: "14px",
                fontWeight: 300,
                color: "#000000",
                backgroundColor: "#FFFFFF",
                border: searchFocused
                  ? "2px solid #00FF66"
                  : "2px solid #000000",
                outline: "none",
              }}
            />

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: "8px",
              }}
            >
              {(
                [
                  { id: "all", label: `All (${filterCounts.all})` },
                  {
                    id: "quiet14",
                    label: `Quiet 14d+ (${filterCounts.quiet14})`,
                  },
                  {
                    id: "quiet30",
                    label: `Quiet 30d+ (${filterCounts.quiet30})`,
                  },
                  {
                    id: "pending",
                    label: `Pending (${filterCounts.pending})`,
                  },
                ] as const
              ).map((item) => {
                const active = filter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="admin-focusable"
                    onClick={() => setFilter(item.id)}
                    style={{
                      padding: "6px 12px",
                      border: "2px solid #000000",
                      backgroundColor: active ? "#000000" : "#FFFFFF",
                      color: active ? "#FFFFFF" : "#000000",
                      fontFamily: "var(--font-dm-sans)",
                      fontSize: "12px",
                      fontWeight: active ? 700 : 300,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}

              <button
                type="button"
                className="admin-focusable"
                onClick={handleCopyEmails}
                disabled={emailableFilteredUsers.length === 0}
                title="Copies filtered users who have reminder emails enabled"
                style={{
                  padding: "6px 12px",
                  border: "2px solid #000000",
                  backgroundColor:
                    copyStatus && copyStatus.startsWith("Copied")
                      ? "#00FF66"
                      : "#FFFFFF",
                  color:
                    emailableFilteredUsers.length === 0
                      ? "#9C9C9C"
                      : copyStatus === "Couldn't copy"
                        ? "#DC2626"
                        : "#000000",
                  boxShadow:
                    emailableFilteredUsers.length === 0
                      ? undefined
                      : "4px 4px 0px 0px #01EFFC",
                  fontFamily: "var(--font-dm-sans)",
                  fontSize: "12px",
                  fontWeight: 700,
                  cursor:
                    emailableFilteredUsers.length === 0
                      ? "not-allowed"
                      : "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {copyStatus ?? `Copy emails (${emailableFilteredUsers.length})`}
              </button>

              <button
                type="button"
                className="admin-focusable"
                onClick={handleEmailFiltered}
                disabled={broadcastableFilteredUsers.length === 0}
                title="Open Founder Broadcast targeted to the filtered onboarded, opted-in users"
                style={{
                  padding: "6px 12px",
                  border: "2px solid #000000",
                  backgroundColor: "#FFFFFF",
                  color:
                    broadcastableFilteredUsers.length === 0
                      ? "#9C9C9C"
                      : "#000000",
                  boxShadow:
                    broadcastableFilteredUsers.length === 0
                      ? undefined
                      : "4px 4px 0px 0px #00FF66",
                  fontFamily: "var(--font-dm-sans)",
                  fontSize: "12px",
                  fontWeight: 700,
                  cursor:
                    broadcastableFilteredUsers.length === 0
                      ? "not-allowed"
                      : "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                Email filtered ({broadcastableFilteredUsers.length})
              </button>
            </div>
          </div>

          {/* Table */}
          <div
            style={{
              border: "2px solid #000000",
              overflowX: "auto",
            }}
          >
            <div style={{ minWidth: "820px" }}>
              {/* Table header */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: tableGridColumns,
                  gap: "12px",
                  padding: "12px 20px",
                  backgroundColor: "#000000",
                  alignItems: "center",
                }}
              >
                {(
                  [
                    { field: "name", label: "User" },
                    { field: "joined", label: "Joined" },
                    { field: "lastLogin", label: "Last Login" },
                    { field: "lastActive", label: "Last Active" },
                    { field: "lastNotification", label: "Last Notification" },
                  ] as const
                ).map(({ field, label }) => (
                  <button
                    key={field}
                    type="button"
                    className="admin-focusable"
                    onClick={() => handleSort(field)}
                    style={{
                      background: "none",
                      border: "none",
                      padding: 0,
                      textAlign: "left",
                      cursor: "pointer",
                      fontFamily: "var(--font-dm-sans)",
                      fontSize: "12px",
                      fontWeight: 700,
                      color: sortField === field ? "#00FF66" : "#FFFFFF",
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {label}
                    {sortIndicator(field)}
                  </button>
                ))}
                <span
                  style={{
                    fontFamily: "var(--font-dm-sans)",
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "#FFFFFF",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                  }}
                >
                  Status
                </span>
              </div>

              {/* Table rows */}
              {filteredUsers.map((user, i) => (
                <div
                  key={user.id}
                  style={{
                    display: "grid",
                    gridTemplateColumns: tableGridColumns,
                    gap: "12px",
                    padding: "12px 20px",
                    borderBottom:
                      i < filteredUsers.length - 1
                        ? "1px solid #E6E6E6"
                        : undefined,
                    alignItems: "center",
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                      }}
                    >
                      <Link
                        href={`/profile/${user.id}`}
                        className="admin-focusable admin-user-link"
                        style={{
                          fontFamily: "var(--font-dm-sans)",
                          fontSize: "14px",
                          fontWeight: 500,
                          color: "#000000",
                          textDecoration: "none",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {user.name}
                      </Link>
                      {(!user.emailNotifications || !user.emailMarketing) && (
                        <span
                          style={{
                            fontFamily: "var(--font-dm-sans)",
                            fontSize: "11px",
                            fontWeight: 700,
                            color: "#808080",
                            backgroundColor: "#E6E6E6",
                            padding: "1px 6px",
                            flexShrink: 0,
                          }}
                        >
                          {!user.emailNotifications && !user.emailMarketing
                            ? "Emails off"
                            : !user.emailMarketing
                              ? "Reminders off"
                              : "Alerts off"}
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "12px",
                        fontWeight: 300,
                        color: "#808080",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {user.email}
                    </div>
                  </div>

                  <span
                    style={{
                      fontFamily: "var(--font-dm-sans)",
                      fontSize: "12px",
                      fontWeight: 300,
                      color: "#808080",
                    }}
                  >
                    {timeAgo(user.joined, nowMs)}
                  </span>

                  <span
                    style={{
                      fontFamily: "var(--font-dm-sans)",
                      fontSize: "12px",
                      fontWeight: 300,
                      color: user.lastLogin ? "#000000" : "#9C9C9C",
                    }}
                  >
                    {user.lastLogin ? timeAgo(user.lastLogin, nowMs) : "Never"}
                  </span>

                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "12px",
                        fontWeight: 300,
                        color: user.lastActive ? "#000000" : "#9C9C9C",
                      }}
                    >
                      {user.lastActive
                        ? timeAgo(user.lastActive.at, nowMs)
                        : "Never"}
                    </div>
                    {user.lastActive && (
                      <div
                        style={{
                          fontFamily: "var(--font-dm-sans)",
                          fontSize: "11px",
                          fontWeight: 300,
                          color: "#808080",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {user.lastActive.kind}
                      </div>
                    )}
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        fontSize: "12px",
                        fontWeight: 300,
                        color: user.lastNotification ? "#000000" : "#9C9C9C",
                      }}
                    >
                      {user.lastNotification
                        ? timeAgo(user.lastNotification.at, nowMs)
                        : "Never"}
                    </div>
                    {user.lastNotification && (
                      <div
                        style={{
                          fontFamily: "var(--font-dm-sans)",
                          fontSize: "11px",
                          fontWeight: 300,
                          color: "#808080",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {user.lastNotification.label}
                      </div>
                    )}
                  </div>

                  <span
                    style={{
                      fontFamily: "var(--font-dm-sans)",
                      fontSize: "12px",
                      fontWeight: 700,
                      color: user.onboarded ? "#000000" : "#808080",
                      backgroundColor: user.onboarded ? "#00FF66" : "#E6E6E6",
                      padding: "2px 8px",
                      textAlign: "center",
                    }}
                  >
                    {user.onboarded ? "Active" : "Pending"}
                  </span>
                </div>
              ))}

              {filteredUsers.length === 0 && (
                <div
                  style={{
                    padding: "24px 20px",
                    fontFamily: "var(--font-dm-sans)",
                    fontSize: "14px",
                    fontWeight: 300,
                    color: "#808080",
                    textAlign: "center",
                  }}
                >
                  No users match your filter
                </div>
              )}
            </div>
          </div>
        </section>

        {/* On-demand Founder Broadcast */}
        <FounderBroadcastSection
          users={users}
          nowMs={nowMs}
          currentAdminEmail={currentAdminEmail}
          replyTo={replyTo}
          customRecipientIds={customBroadcastIds}
          onClearCustomRecipients={() => setCustomBroadcastIds(null)}
          sectionRef={broadcastRef}
        />
      </div>
    </div>
  );
}
