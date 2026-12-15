interface BrandLogoProps {
  compact?: boolean;
}

/**
 * Custom CineLedger geometric 35mm film-gate & financial ledger monogram.
 * Palette: Criterion Crimson (#E63946), Burnished Copper (#D97742), Projection Gold (#E9B44C) on #141213.
 */
export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div className="cl-logo-wrap">
      <svg
        width="38"
        height="38"
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="cl-logo-svg"
        aria-hidden="true"
      >
        <rect x="2" y="4" width="36" height="32" rx="3" fill="#141213" stroke="#3B3335" strokeWidth="1.5" />
        {/* Left & Right 35mm sprocket perforations */}
        <rect x="5.5" y="8" width="3" height="4" rx="0.5" fill="#5E5654" />
        <rect x="5.5" y="18" width="3" height="4" rx="0.5" fill="#E63946" />
        <rect x="5.5" y="28" width="3" height="4" rx="0.5" fill="#5E5654" />

        <rect x="31.5" y="8" width="3" height="4" rx="0.5" fill="#5E5654" />
        <rect x="31.5" y="18" width="3" height="4" rx="0.5" fill="#E9B44C" />
        <rect x="31.5" y="28" width="3" height="4" rx="0.5" fill="#5E5654" />

        {/* Central geometric aperture "C" + Ledger Bars */}
        <path
          d="M25.5 13.5H16.5C14.8431 13.5 13.5 14.8431 13.5 16.5V23.5C13.5 25.1569 14.8431 26.5 16.5 26.5H25.5"
          stroke="#F5F2EB"
          strokeWidth="2.6"
          strokeLinecap="square"
        />
        <rect x="17.5" y="20.5" width="2.4" height="3.2" fill="#D97742" />
        <rect x="21" y="18.2" width="2.4" height="5.5" fill="#E63946" />
        <rect x="24.5" y="16" width="2.4" height="7.7" fill="#E9B44C" />
      </svg>

      {!compact && (
        <div className="cl-logo-text">
          <span className="cl-logo-title">CINELEDGER</span>
          <span className="cl-logo-sub">PROJECTION · 22</span>
        </div>
      )}
    </div>
  );
}
