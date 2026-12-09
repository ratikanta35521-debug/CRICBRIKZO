import React, { useEffect, useState } from 'react';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, 2650);

    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, 3000);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <div
      role="status"
      aria-label="Welcome to Cricbrikzo"
      className={`fixed inset-0 z-[100] flex items-center justify-center px-6 bg-[#041812] text-white transition-opacity duration-350 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Ambient emerald & gold stadium glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full bg-emerald-500/20 blur-[120px]" />
        <div className="absolute -bottom-24 left-1/2 -translate-x-1/2 w-[420px] h-[360px] rounded-full bg-amber-400/15 blur-[110px]" />
      </div>

      <div className="relative z-10 max-w-xl w-full flex flex-col items-center text-center animate-splash-up">
        {/* Circular cb Logo with animated emerald-gold ring */}
        <div className="relative mb-6">
          <div
            aria-hidden="true"
            className="absolute -inset-2 rounded-full bg-gradient-to-tr from-emerald-400 via-amber-300 to-emerald-500 opacity-75 blur-sm animate-pulse"
          />
          <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full p-1 bg-gradient-to-tr from-emerald-400 via-amber-300 to-emerald-500 shadow-2xl">
            <img
              src="/api/icon.png?size=192"
              alt="Cricbrikzo Logo"
              className="w-full h-full rounded-full object-cover bg-white"
            />
          </div>
        </div>

        {/* Bold Emerald-Gold Heading */}
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight bg-gradient-to-r from-emerald-300 via-amber-200 to-amber-400 bg-clip-text text-transparent drop-shadow-sm">
          Welcome To Our Cricbrikzo
        </h1>

        {/* Subtext */}
        <p className="mt-3 text-sm sm:text-base font-semibold tracking-wider uppercase text-amber-300/95">
          Powered By Rajesh Barik
        </p>

        {/* Smooth 3-Second Progress Track */}
        <div className="mt-8 w-48 sm:w-64 h-1 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full w-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-emerald-300 animate-splash-progress" />
        </div>
      </div>
    </div>
  );
};
