import type { ReactNode } from "react";

export type IconName =
  | "overview"
  | "policyholders"
  | "policies"
  | "claims"
  | "reimbursements"
  | "plus"
  | "chevron"
  | "close";

interface IconProps {
  name: IconName;
}

export function Icon({ name }: IconProps) {
  const paths: Record<IconName, ReactNode> = {
    overview: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    policyholders: (
      <>
        <circle cx="9" cy="7" r="3" />
        <path d="M3.5 21v-2.2A5.8 5.8 0 0 1 9.3 13h.4a5.8 5.8 0 0 1 5.8 5.8V21" />
        <path d="M16 11a3 3 0 0 0 0-6M17 14h4M19 12v4" />
      </>
    ),
    policies: (
      <>
        <path d="M6 3h9l4 4v14H6z" />
        <path d="M14 3v5h5M9 12h7M9 16h7" />
      </>
    ),
    claims: (
      <>
        <path d="M7 3h10v4H7zM5 7h14v14H5z" />
        <path d="M9 12h6M9 16h4" />
      </>
    ),
    reimbursements: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M7 9h10M7 13h6M7 17h4" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    chevron: <path d="m9 18 6-6-6-6" />,
    close: <path d="M6 6l12 12M18 6 6 18" />,
  };

  return (
    <svg
      aria-hidden="true"
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
