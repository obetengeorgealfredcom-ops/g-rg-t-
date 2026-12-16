interface GeofredIconProps {
  size?: number;
  className?: string;
}

export function GeofredIcon({ size = 36, className = '' }: GeofredIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient
          id="geofred_badge_grad"
          x1="12"
          y1="8"
          x2="116"
          y2="120"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0C8C4C" />
          <stop offset="100%" stopColor="#065A30" />
        </linearGradient>
        <linearGradient
          id="geofred_gold_grad"
          x1="80"
          y1="16"
          x2="108"
          y2="44"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFE14D" />
          <stop offset="100%" stopColor="#FFC700" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="120" height="120" rx="30" fill="url(#geofred_badge_grad)" />
      <rect
        x="7"
        y="7"
        width="114"
        height="114"
        rx="27"
        stroke="#FFFFFF"
        strokeOpacity="0.2"
        strokeWidth="2"
      />
      <path
        d="M18 93C38 81 90 81 110 93"
        stroke="#FFFFFF"
        strokeOpacity="0.24"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M27 106C49 97 79 97 101 106"
        stroke="#FFC700"
        strokeOpacity="0.55"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M64 20C43.5 20 27 36.2 27 56.2C27 78.6 54.6 101.8 61.5 107.2C63 108.4 65 108.4 66.5 107.2C73.4 101.8 101 78.6 101 56.2C101 36.2 84.5 20 64 20Z"
        fill="#FFFFFF"
      />
      <circle cx="64" cy="56" r="22" fill="#0A7A42" />
      <ellipse
        cx="64"
        cy="56"
        rx="10.5"
        ry="22"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeOpacity="0.92"
      />
      <path
        d="M42.5 56H85.5"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeOpacity="0.92"
      />
      <path
        d="M46 46.5C51.5 49 57.5 50.2 64 50.2C70.5 50.2 76.5 49 82 46.5"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeOpacity="0.78"
        strokeLinecap="round"
      />
      <path
        d="M46 65.5C51.5 63 57.5 61.8 64 61.8C70.5 61.8 76.5 63 82 65.5"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeOpacity="0.78"
        strokeLinecap="round"
      />
      <circle
        cx="94"
        cy="30"
        r="13.5"
        fill="url(#geofred_gold_grad)"
        stroke="#065A30"
        strokeWidth="3"
      />
      <path
        d="M94 23L96.2 27.6L101.2 28.3L97.5 31.8L98.4 36.8L94 34.4L89.6 36.8L90.5 31.8L86.8 28.3L91.8 27.6L94 23Z"
        fill="#111111"
      />
    </svg>
  );
}

interface GeofredLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export function GeofredLogo({ size = 'md', showTagline = false }: GeofredLogoProps) {
  const iconSize = size === 'sm' ? 30 : size === 'lg' ? 46 : 36;
  const textClass =
    size === 'sm'
      ? 'text-lg'
      : size === 'lg'
        ? 'text-2xl sm:text-3xl'
        : 'text-xl sm:text-2xl';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <GeofredIcon size={iconSize} className="shrink-0 drop-shadow-xs" />
      <div className="flex flex-col leading-none">
        <div className="inline-flex items-center gap-1.5">
          <span
            className={`${textClass} font-display font-extrabold tracking-tight text-[#0A7A42] dark:text-[#34D399]`}
          >
            GEOFRED
          </span>
          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#FFC700] text-[#111111] text-[9px] font-extrabold tracking-wider uppercase">
            LIVE
          </span>
        </div>
        {showTagline && (
          <span className="text-[10px] font-bold tracking-wide text-[#555555] dark:text-[#A1A1AA] mt-0.5">
            Your Street · Your World · Your Trust
          </span>
        )}
      </div>
    </div>
  );
}
