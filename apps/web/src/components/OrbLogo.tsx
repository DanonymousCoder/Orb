import React from 'react';

interface OrbLogoProps {
  className?: string;
  size?: number;
  textColor?: string;
  symbolColor?: string;
}

export const OrbLogo: React.FC<OrbLogoProps> = ({
  className = '',
  size = 28,
  textColor = 'text-slate-900',
  symbolColor = 'text-[#075E57]',
}) => {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <div className={`relative flex items-center justify-center ${symbolColor}`} style={{ width: size, height: size }}>
        <svg
          viewBox="0 0 28 28"
          width={size}
          height={size}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Outer ring */}
          <circle
            cx="14"
            cy="14"
            r="11"
            stroke="currentColor"
            strokeWidth="3"
          />
          {/* Offset orbiting dot at upper right (~2 o'clock) matching Figma */}
          <circle
            cx="18.5"
            cy="9.5"
            r="3"
            fill="currentColor"
          />
        </svg>
      </div>
      <span className={`font-semibold tracking-tight font-sans text-xl leading-none ${textColor}`}>
        orb
      </span>
    </div>
  );
};
