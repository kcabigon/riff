"use client";

import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import Avatar from "@/components/shared/Avatar";
import Dropdown from "@/components/shared/Dropdown";
import type { DropdownItem } from "@/components/shared/Dropdown";
import { useProfileNavigation } from "@/hooks/useProfileNavigation";

interface AvatarDropdownProps {
  user: {
    id: string;
    username: string | null;
    name: string | null;
    avatarUrl: string | null;
  };
}

export default function AvatarDropdown({ user }: AvatarDropdownProps) {
  const router = useRouter();
  const pathname = usePathname();
  const handleProfileClick = useProfileNavigation();

  const items: DropdownItem[] = [
    {
      type: "action",
      label: "Profile",
      onClick: () => handleProfileClick(user.id),
    },
    {
      type: "action",
      label: "Account",
      onClick: () => router.push("/account"),
    },
    {
      type: "action",
      label: "How Riff works",
      onClick: () => {
        if (pathname === "/home") {
          window.history.pushState(null, "", "/home?view=guide");
          window.scrollTo(0, 0);
        } else {
          router.push("/home?view=guide");
        }
      },
    },
    {
      type: "action",
      label: "About",
      onClick: () => router.push("/about"),
    },
    {
      type: "action",
      label: "Log out",
      onClick: () => signOut({ callbackUrl: "/" }),
    },
  ];

  return (
    <Dropdown
      trigger={<Avatar user={user} size={40} borderColor="#FFFFFF" />}
      items={items}
      align="right"
    />
  );
}
